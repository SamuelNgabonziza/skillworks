import { describe, expect, it } from 'vitest'
import { appLink, renderNotificationEmail } from '../../supabase/functions/_shared/notification-email.ts'
import { SmtpClient, buildMessage, dotStuff, encodeWords, isQuotaReply, type SmtpConn } from '../../supabase/functions/_shared/smtp.ts'

const SITE = 'https://skillworksfortisa.vercel.app'

describe('notification email rendering', () => {
  it('escapes user text and only links to /app paths on the site', () => {
    const e = renderNotificationEmail('new_quotation', { title: 'New quotation <b>', body: '"Bags" <script>x</script>', link_path: '/app/requests/abc' }, SITE)
    expect(e.html).not.toContain('<script>')
    expect(e.html).toContain('&lt;script&gt;')
    expect(e.html).toContain(`${SITE}/app/requests/abc`)
    expect(appLink(SITE, 'https://evil.example/app')).toBe(`${SITE}/app`)
    expect(appLink(SITE, '/app/../x?y')).toBe(`${SITE}/app`)
    expect(e.text).toContain('Compare quotations: https://skillworksfortisa.vercel.app/app/requests/abc')
  })

  it('renders digests with a cap and refuses empty digests or bad tokens', () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ title: `Request ${i}`, link_path: `/app/incoming/${i}` }))
    const d = renderNotificationEmail('match_digest', { items }, SITE)
    expect(d.subject).toBe('12 new requests match your workshop')
    expect(d.html).toContain('And 2 more.')
    expect(() => renderNotificationEmail('match_digest', { items: [] }, SITE)).toThrow()
    expect(() => renderNotificationEmail('verify_email', { token: 'abc' }, SITE)).toThrow()
    const v = renderNotificationEmail('verify_email', { token: 'a'.repeat(64) }, SITE)
    expect(v.text).toContain(`${SITE}/app/notifications?verify=${'a'.repeat(64)}`)
    expect(v.text).toContain('24 hours')
  })
})

describe('SMTP message and client', () => {
  it('encodes headers so subjects cannot inject headers', () => {
    const m = buildMessage({ fromName: 'SkillWorks', from: 'a@b.c', to: 'x@y.z', subject: 'Hi\r\nBcc: evil@x.y', text: 't', html: '<p>h</p>', messageId: 'n-1@s' })
    expect(m).not.toMatch(/^Bcc:/m)
    expect(m).toMatch(/^Subject: =\?UTF-8\?B\?/m)
    expect(dotStuff('a\n.b')).toBe('a\r\n..b')
    const subject = 'Confirm your email for SkillWorks notifications — ÉÉÉ'
    const words = encodeWords(subject).split('\r\n ')
    expect(words.length).toBeGreaterThan(1)
    expect(words.every((w) => w.length <= 75)).toBe(true)
    expect(words.map((w) => Buffer.from(w.slice(10, -2), 'base64').toString('utf8')).join('')).toBe(subject)
  })

  it('classifies quota replies', () => {
    expect(isQuotaReply({ code: 550, text: '5.4.5 Daily user sending limit exceeded' })).toBe(true)
    expect(isQuotaReply({ code: 550, text: '5.1.1 No such user' })).toBe(false)
  })

  function fakeServer(replies: (string | null)[]) {
    const written: string[] = []
    const queue = [...replies]
    const enc = new TextEncoder()
    const conn: SmtpConn = {
      async read(p) {
        const next = queue.shift()
        if (next === undefined || next === null) return null
        const b = enc.encode(next)
        p.set(b)
        return b.length
      },
      async write(p) { written.push(new TextDecoder().decode(p)); return p.length },
      close() {},
    }
    return { conn, written }
  }

  it('reports sent, permanent failure, and uncertain outcomes; marks before committing', async () => {
    const ok = fakeServer(['220 hi\r\n', '250-smtp\r\n250 AUTH PLAIN\r\n', '235 ok\r\n', '250 ok\r\n', '250 ok\r\n', '354 go\r\n', '250 queued\r\n'])
    const c = new SmtpClient(ok.conn)
    await c.open('skillworks', 'u', 'p')
    const marks: string[] = []
    expect(await c.send('a@b.c', 'x@y.z', 'body', async () => { marks.push(ok.written.at(-1)!) })).toEqual({ status: 'sent' })
    expect(marks[0]).toBe('body') // marked after the body, before the final dot
    expect(ok.written.at(-1)).toBe('\r\n.\r\n')

    const bad = fakeServer(['250 ok\r\n', '550 5.1.1 no user\r\n', '250 reset\r\n'])
    expect((await new SmtpClient(bad.conn).send('a@b.c', 'x@y.z', 'b', async () => {})).status).toBe('failed')

    const lost = fakeServer(['250 ok\r\n', '250 ok\r\n', '354 go\r\n', null])
    expect((await new SmtpClient(lost.conn).send('a@b.c', 'x@y.z', 'b', async () => {})).status).toBe('uncertain')

    const quota = fakeServer(['250 ok\r\n', '250 ok\r\n', '354 go\r\n', '550 5.4.5 Daily user sending limit exceeded\r\n'])
    expect(await new SmtpClient(quota.conn).send('a@b.c', 'x@y.z', 'b', async () => {})).toMatchObject({ status: 'retry', fatal: 'quota' })

    const auth = fakeServer(['220 hi\r\n', '250 AUTH\r\n', '535 5.7.8 bad credentials\r\n'])
    await expect(new SmtpClient(auth.conn).open('s', 'u', 'p')).rejects.toMatchObject({ kind: 'auth' })
  })
})
