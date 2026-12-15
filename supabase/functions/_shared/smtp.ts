// Minimal SMTP client for the notification worker. It tracks whether the message body has been handed to the
// server, so a lost reply after that point is reported as 'uncertain' (never retried) instead of risking duplicates.

export interface SmtpConn {
  read(p: Uint8Array): Promise<number | null>
  write(p: Uint8Array): Promise<number>
  close(): void
}

export interface Reply { code: number; text: string }

export type SendOutcome =
  | { status: 'sent' }
  | { status: 'uncertain'; detail: string }
  | { status: 'retry'; detail: string; fatal?: 'quota' }
  | { status: 'failed'; detail: string }

export class SmtpError extends Error {
  readonly reply?: Reply
  readonly kind: 'auth' | 'quota' | 'protocol' | 'network'
  constructor(message: string, reply?: Reply, kind: 'auth' | 'quota' | 'protocol' | 'network' = 'protocol') {
    super(message)
    this.reply = reply
    this.kind = kind
  }
}

const enc = new TextEncoder()
const dec = new TextDecoder()

/** Gmail quota/rate replies (e.g. 550 5.4.5, 421 4.7.0, 454 4.7.0) pause sending instead of failing jobs. */
export function isQuotaReply(r: Reply): boolean {
  return /\b5\.4\.5\b|\b4\.7\.0\b|\b4\.7\.28\b|daily (user )?sending (quota|limit)/i.test(r.text) || r.code === 421
}

export class SmtpClient {
  private buffer = ''
  private conn: SmtpConn
  private timeoutMs: number
  constructor(conn: SmtpConn, timeoutMs = 30_000) {
    this.conn = conn
    this.timeoutMs = timeoutMs
  }

  private async readLine(): Promise<string> {
    while (!this.buffer.includes('\r\n')) {
      const chunk = new Uint8Array(4096)
      let timer: ReturnType<typeof setTimeout> | undefined
      const n = await Promise.race([
        this.conn.read(chunk),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new SmtpError('SMTP read timed out', undefined, 'network')), this.timeoutMs) }),
      ]).finally(() => clearTimeout(timer))
      if (n === null) throw new SmtpError('SMTP connection closed', undefined, 'network')
      this.buffer += dec.decode(chunk.subarray(0, n))
    }
    const i = this.buffer.indexOf('\r\n')
    const line = this.buffer.slice(0, i)
    this.buffer = this.buffer.slice(i + 2)
    return line
  }

  async reply(): Promise<Reply> {
    const lines: string[] = []
    for (;;) {
      const line = await this.readLine()
      lines.push(line.slice(4))
      if (!/^\d{3}-/.test(line)) return { code: Number(line.slice(0, 3)), text: lines.join(' ') }
    }
  }

  private async write(data: string) {
    try {
      const bytes = enc.encode(data)
      let off = 0
      while (off < bytes.length) off += await this.conn.write(bytes.subarray(off))
    } catch (e) {
      throw new SmtpError(`SMTP write failed: ${(e as Error).name}`, undefined, 'network')
    }
  }

  async command(line: string): Promise<Reply> {
    await this.write(line + '\r\n')
    return this.reply()
  }

  async open(host: string, user?: string, pass?: string) {
    const greeting = await this.reply()
    if (greeting.code !== 220) throw new SmtpError('Unexpected SMTP greeting', greeting)
    const ehlo = await this.command(`EHLO ${host}`)
    if (ehlo.code !== 250) throw new SmtpError('EHLO rejected', ehlo)
    if (user) {
      const auth = await this.command(`AUTH PLAIN ${btoa(`\0${user}\0${pass ?? ''}`)}`)
      if (auth.code !== 235) throw new SmtpError('SMTP authentication failed', auth, isQuotaReply(auth) ? 'quota' : 'auth')
    }
  }

  /** Sends one message. `beforeCommit` runs just before the final "." that hands the message to the server. */
  async send(from: string, to: string, message: string, beforeCommit: () => Promise<void>): Promise<SendOutcome> {
    const classify = (r: Reply, step: string): SendOutcome => {
      const detail = `${step} ${r.code}`
      if (isQuotaReply(r)) return { status: 'retry', detail, fatal: 'quota' }
      return r.code >= 500 ? { status: 'failed', detail } : { status: 'retry', detail }
    }
    const mail = await this.command(`MAIL FROM:<${from}>`)
    if (mail.code !== 250) return classify(mail, 'MAIL')
    const rcpt = await this.command(`RCPT TO:<${to}>`)
    if (rcpt.code !== 250 && rcpt.code !== 251) { await this.command('RSET').catch(() => null); return classify(rcpt, 'RCPT') }
    const data = await this.command('DATA')
    if (data.code !== 354) return classify(data, 'DATA')
    await this.write(dotStuff(message))
    await beforeCommit()
    await this.write('\r\n.\r\n')
    try {
      const done = await this.reply()
      if (done.code === 250) return { status: 'sent' }
      return classify(done, 'END')
    } catch (e) {
      return { status: 'uncertain', detail: `no reply after message: ${(e as Error).message}`.slice(0, 200) }
    }
  }

  async quit() {
    try { await this.command('QUIT') } catch { /* ignore */ }
    try { this.conn.close() } catch { /* ignore */ }
  }
}

export function dotStuff(message: string): string {
  return message.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..')
}

/** RFC 2047 encoded words (each at most 75 characters), folded onto continuation lines. */
export function encodeWords(s: string): string {
  const words: string[] = []
  let chunk = ''
  for (const ch of s) {
    if (enc.encode(chunk + ch).length > 45) { words.push(chunk); chunk = '' }
    chunk += ch
  }
  if (chunk || words.length === 0) words.push(chunk)
  return words.map((w) => `=?UTF-8?B?${base64(w)}?=`).join('\r\n ')
}
const wrap76 = (s: string) => s.replace(/.{1,76}/g, (m) => m + '\r\n')

export function base64(s: string): string {
  const bytes = enc.encode(s)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin)
}

export function stripControl(s: string): string {
  // eslint-disable-next-line no-control-regex
  return s.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()
}

export interface MessageParts { fromName: string; from: string; to: string; subject: string; text: string; html: string; messageId: string; date?: Date }

/** Builds a multipart/alternative message. Header values are RFC 2047 encoded, so they cannot inject headers. */
export function buildMessage(p: MessageParts): string {
  const boundary = `sw-${crypto.randomUUID()}`
  return [
    `From: ${encodeWords(stripControl(p.fromName))} <${stripControl(p.from)}>`,
    `To: <${stripControl(p.to)}>`,
    `Subject: ${encodeWords(stripControl(p.subject))}`,
    `Date: ${(p.date ?? new Date()).toUTCString()}`,
    `Message-ID: <${stripControl(p.messageId)}>`,
    'MIME-Version: 1.0',
    'Auto-Submitted: auto-generated',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(base64(p.text)),
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(base64(p.html)),
    `--${boundary}--`,
  ].join('\r\n')
}
