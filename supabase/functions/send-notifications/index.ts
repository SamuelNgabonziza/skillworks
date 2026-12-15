// Notification email worker. Invoked every 2 minutes by pg_cron (public._invoke_notification_worker) with a shared
// secret; it claims due outbox jobs through service-role RPCs (which enforce the kill switch, quotas, verified
// recipients and opt-outs) and sends them over Gmail SMTP (TLS, port 465). Logs contain job ids and SMTP codes only.
import { createClient } from '@supabase/supabase-js'
import { SmtpClient, SmtpError, buildMessage, type SmtpConn } from '../_shared/smtp.ts'
import { renderNotificationEmail, type EmailTemplate } from '../_shared/notification-email.ts'

const env = (k: string, d = '') => Deno.env.get(k) ?? d
const TIME_BUDGET_MS = 45_000
const MAX_PER_RUN = 20
const PAUSE_MINUTES = 60

type Job = { id: number; template: EmailTemplate; payload: Record<string, unknown>; recipient: string; attempts: number }

function sameSecret(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

const log = (entry: Record<string, unknown>) => console.log(JSON.stringify({ worker: 'send-notifications', ...entry }))

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  if (!sameSecret(req.headers.get('x-worker-secret') ?? '', env('NOTIFY_WORKER_SECRET'))) {
    return new Response('Unauthorized', { status: 401 })
  }

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })
  const host = env('NOTIFY_SMTP_HOST', 'smtp.gmail.com')
  const port = Number(env('NOTIFY_SMTP_PORT', '465'))
  const tls = env('NOTIFY_SMTP_TLS', 'true') !== 'false'
  const user = env('NOTIFY_SMTP_USER')
  const from = env('NOTIFY_SMTP_FROM', user)
  const siteUrl = env('NOTIFY_SITE_URL', 'https://skillworksfortisa.vercel.app')
  if (!from) return Response.json({ error: 'Sender not configured' }, { status: 500 })

  const started = Date.now()
  let smtp: SmtpClient | null = null
  const counts = { sent: 0, uncertain: 0, retry: 0, failed: 0 }

  const complete = (id: number, ok: boolean, error: string | null, permanent = false) =>
    db.rpc('complete_notification_job', { p_id: id, p_ok: ok, p_error: error, p_permanent: permanent })
  const release = (ids: number[]) => (ids.length ? db.rpc('release_notification_jobs', { p_ids: ids }) : Promise.resolve())
  const pause = (reason: string) => db.rpc('pause_notification_email', { p_minutes: PAUSE_MINUTES, p_reason: reason })
  const closeSmtp = async () => { await smtp?.quit(); smtp = null }

  async function connect(): Promise<SmtpClient> {
    const conn: SmtpConn = tls ? await Deno.connectTls({ hostname: host, port }) : await Deno.connect({ hostname: host, port })
    const client = new SmtpClient(conn)
    await client.open('skillworks', user || undefined, env('NOTIFY_SMTP_PASS'))
    return client
  }

  let processed = 0
  try {
    while (processed < MAX_PER_RUN && Date.now() - started < TIME_BUDGET_MS) {
      const { data, error } = await db.rpc('claim_notification_jobs', { p_limit: Math.min(5, MAX_PER_RUN - processed) })
      if (error) { log({ error: 'claim failed', code: error.code }); break }
      const jobs = (data ?? []) as Job[]
      if (jobs.length === 0) break
      for (let i = 0; i < jobs.length; i++) {
        const job = jobs[i]
        processed++
        let email
        try {
          email = renderNotificationEmail(job.template, job.payload, siteUrl)
        } catch (e) {
          await complete(job.id, false, `render: ${(e as Error).message}`, true)
          counts.failed++
          continue
        }
        try {
          smtp ??= await connect()
        } catch (e) {
          const err = e as SmtpError
          await release(jobs.slice(i).map((j) => j.id))
          if (err.kind === 'auth' || err.kind === 'quota') await pause(`smtp ${err.kind} ${err.reply?.code ?? ''}`.trim())
          log({ error: 'smtp connect failed', kind: err.kind ?? 'network', code: err.reply?.code })
          return Response.json({ ...counts, stopped: err.kind ?? 'network' }, { status: 503 })
        }
        const message = buildMessage({
          fromName: 'SkillWorks', from, to: job.recipient, subject: email.subject, text: email.text, html: email.html,
          messageId: `notification-${job.id}@skillworksfortisa.vercel.app`,
        })
        let outcome
        try {
          outcome = await smtp.send(from, job.recipient, message, async () => {
            const { error: markError } = await db.rpc('mark_notification_job_data_sent', { p_id: job.id })
            if (markError) throw new SmtpError('could not record send start', undefined, 'network')
          })
        } catch (e) {
          // Failed before the message was committed: safe to retry with a fresh connection.
          await closeSmtp()
          await complete(job.id, false, `smtp: ${(e as Error).message}`.slice(0, 200))
          counts.retry++
          log({ job: job.id, outcome: 'retry', kind: (e as SmtpError).kind })
          continue
        }
        log({ job: job.id, outcome: outcome.status, detail: 'detail' in outcome ? outcome.detail : undefined })
        if (outcome.status === 'sent') {
          await complete(job.id, true, null); counts.sent++
        } else if (outcome.status === 'uncertain') {
          await complete(job.id, true, `delivery unconfirmed: ${outcome.detail}`); counts.uncertain++
          await closeSmtp()
        } else if (outcome.status === 'failed') {
          await complete(job.id, false, outcome.detail, true); counts.failed++
        } else if (outcome.fatal === 'quota') {
          // Gmail refused for quota: requeue without using an attempt, then pause.
          counts.retry++
          await release(jobs.slice(i).map((j) => j.id))
          await pause(`gmail quota ${outcome.detail}`)
          await closeSmtp()
          return Response.json({ ...counts, stopped: 'quota' }, { status: 503 })
        } else {
          await complete(job.id, false, outcome.detail); counts.retry++
        }
      }
    }
  } finally {
    await closeSmtp()
  }
  return Response.json(counts)
})
