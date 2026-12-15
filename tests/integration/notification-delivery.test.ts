import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { SUPABASE_URL, admin, newUser, type Client } from './helpers.ts'
import type { Database } from '../../src/types/database.types.ts'

// Local only: the worker secret and Mailpit settings come from supabase/functions/.env (see docs/DEPLOYMENT.md).
const secret = (() => {
  try { return /^NOTIFY_WORKER_SECRET=(.+)$/m.exec(readFileSync('supabase/functions/.env', 'utf8'))?.[1] ?? '' } catch { return '' }
})()
const MAILPIT = 'http://127.0.0.1:54324/api/v1'

const settings = (patch: Database['public']['Tables']['platform_settings']['Update']) => admin.from('platform_settings').update(patch).eq('id', true)
const runWorker = (s = secret) => fetch(`${SUPABASE_URL}/functions/v1/send-notifications`, { method: 'POST', headers: { 'x-worker-secret': s } })
const job = async (id: number) => (await admin.from('notification_outbox').select('*').eq('id', id).single()).data!
async function inbox(email: string) {
  const res = await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:"${email}"`)}`)
  return ((await res.json()) as { messages: { ID: string; Subject: string }[] }).messages
}
async function verified() {
  const u = await newUser('customer')
  expect((await u.client.rpc('request_notification_email_verification')).error).toBeNull()
  return u
}
async function confirmFromEmail(u: { client: Client; email: string }) {
  const [msg] = await inbox(u.email)
  const body = await (await fetch(`${MAILPIT}/message/${msg.ID}`)).json() as { Text: string }
  const token = /verify=([0-9a-f]{64})/.exec(body.Text)![1]
  expect((await u.client.rpc('confirm_notification_email', { p_token: token })).error).toBeNull()
}

// Earlier local runs count against the rolling 24 h quotas; age them out so each run starts with a full budget.
beforeAll(async () => {
  await admin.from('notification_outbox').update({ sent_at: new Date(Date.now() - 25 * 3600_000).toISOString() })
    .gt('sent_at', new Date(Date.now() - 24 * 3600_000).toISOString())
})

describe.skipIf(!secret)('send-notifications worker (local Mailpit)', () => {
  afterAll(async () => { await settings({ notification_email_enabled: false, notification_email_paused_until: null, notification_email_pause_reason: null }) })

  it('rejects calls without the worker secret', async () => {
    expect((await runWorker('wrong')).status).toBe(401)
    expect((await fetch(`${SUPABASE_URL}/functions/v1/send-notifications`, { method: 'POST' })).status).toBe(401)
  })

  it('sends nothing while the kill switch is off, then delivers verification and notification emails', async () => {
    await settings({ notification_email_enabled: false })
    const u = await verified()
    await runWorker()
    expect(await inbox(u.email)).toHaveLength(0)

    await settings({ notification_email_enabled: true, notification_email_paused_until: null })
    expect((await runWorker()).status).toBe(200)
    expect((await inbox(u.email)).map((m) => m.Subject)).toEqual(['Confirm your email for SkillWorks notifications'])
    await confirmFromEmail(u)

    const queued = await admin.from('notification_outbox').insert({
      user_id: u.user.id, template: 'order_status', dedupe_key: `delivery:${u.user.id}`,
      payload: { title: 'Your order is ready, please confirm completion', body: '"Bags <b>"', link_path: '/app/orders/x1' },
    }).select().single()
    await runWorker()
    expect(await job(queued.data!.id)).toMatchObject({ status: 'sent', attempts: 1, last_error: null })
    const msgs = await inbox(u.email)
    expect(msgs.map((m) => m.Subject)).toContain('Your order is ready, please confirm completion')
    const full = await (await fetch(`${MAILPIT}/message/${msgs.find((m) => m.Subject.startsWith('Your order'))!.ID}`)).json() as { HTML: string; Text: string }
    expect(full.HTML).toContain('&lt;b&gt;')
    expect(full.Text).toContain('View order: http://localhost:5173/app/orders/x1')
    // The token is removed from the stored payload once sent.
    const verifyJob = (await admin.from('notification_outbox').select('payload').eq('user_id', u.user.id).eq('template', 'verify_email').single()).data!
    expect(verifyJob.payload).not.toHaveProperty('token')
  })

  it('pausing stops delivery until the pause ends', async () => {
    const u = await verified()
    await settings({ notification_email_enabled: true, notification_email_paused_until: new Date(Date.now() + 3600_000).toISOString() })
    await runWorker()
    expect(await inbox(u.email)).toHaveLength(0)
    expect((await admin.rpc('_invoke_notification_worker')).data).toBeNull()
    await settings({ notification_email_paused_until: null })
    await runWorker()
    expect(await inbox(u.email)).toHaveLength(1)
  })
})

describe('delivery bookkeeping', () => {
  afterAll(async () => { await settings({ notification_email_enabled: false }) })

  it('records a lost lease after SMTP handover as sent-unconfirmed, and releases unsent jobs without using an attempt', async () => {
    const u = await newUser('customer')
    const ins = async (key: string) => (await admin.from('notification_outbox').insert({ user_id: u.user.id, template: 'verify_email', dedupe_key: `${key}:${u.user.id}`, payload: { email: u.email, token: 'x' } }).select().single()).data!
    const handed = await ins('handed')
    const stale = new Date(Date.now() - 11 * 60_000).toISOString()
    await admin.from('notification_outbox').update({ status: 'sending', attempts: 1, locked_at: stale, data_sent_at: stale }).eq('id', handed.id)
    const unsent = await ins('unsent')
    await admin.from('notification_outbox').update({ status: 'sending', attempts: 2, locked_at: new Date().toISOString() }).eq('id', unsent.id)

    await settings({ notification_email_enabled: true, notification_email_paused_until: new Date(Date.now() + 60_000).toISOString() })
    await admin.rpc('claim_notification_jobs', { p_limit: 0 }) // paused: nothing changes
    expect((await job(handed.id)).status).toBe('sending')
    await settings({ notification_email_paused_until: null })
    await admin.rpc('claim_notification_jobs', { p_limit: 0 })
    expect(await job(handed.id)).toMatchObject({ status: 'sent', attempts: 1 })
    expect((await job(handed.id)).last_error).toMatch(/unconfirmed/)
    expect((await job(handed.id)).payload).not.toHaveProperty('token')

    await admin.rpc('release_notification_jobs', { p_ids: [unsent.id] })
    expect(await job(unsent.id)).toMatchObject({ status: 'pending', attempts: 1, locked_at: null })
    expect((await admin.rpc('mark_notification_job_data_sent', { p_id: unsent.id })).error).not.toBeNull()

    await admin.rpc('pause_notification_email', { p_minutes: 60, p_reason: 'smtp auth 535' })
    const s = (await admin.from('platform_settings').select('notification_email_paused_until, notification_email_pause_reason').single()).data!
    expect(s.notification_email_pause_reason).toBe('smtp auth 535')
    expect(new Date(s.notification_email_paused_until!).getTime()).toBeGreaterThan(Date.now() + 50 * 60_000)
    await settings({ notification_email_paused_until: null, notification_email_pause_reason: null })
    const anonUser = await newUser('customer')
    expect((await anonUser.client.rpc('pause_notification_email', { p_minutes: 1, p_reason: 'x' })).error).not.toBeNull()
    expect((await anonUser.client.rpc('_invoke_notification_worker')).error).not.toBeNull()
  })
})
