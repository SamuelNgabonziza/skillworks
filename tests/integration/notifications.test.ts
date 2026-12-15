import { describe, expect, it } from 'vitest'
import { admin, newUser, type Client } from './helpers.ts'
import { bagWorkshop, inDays, matchEligible, openBagRequest, quotationArgs } from './fixtures.ts'

const notes = async (client: Client) =>
  (await client.from('notifications').select('type, title, body, link_path, dedupe_key, read_at').order('created_at')).data!
const outbox = async (userId: string) =>
  (await admin.from('notification_outbox').select('*').eq('user_id', userId).order('id')).data!

async function verifyEmail(user: { client: Client; user: { id: string } }) {
  expect((await user.client.rpc('request_notification_email_verification')).error).toBeNull()
  const job = (await outbox(user.user.id)).find((j) => j.template === 'verify_email')!
  const token = (job.payload as { token: string }).token
  expect((await user.client.rpc('confirm_notification_email', { p_token: 'wrong' })).error?.message).toMatch(/invalid or has expired/)
  expect((await user.client.rpc('confirm_notification_email', { p_token: token })).error).toBeNull()
  await admin.from('notification_outbox').update({ status: 'sent', sent_at: new Date().toISOString() }).eq('id', job.id)
}

async function setEmail(enabled: boolean, daily = 100, perRecipient = 10) {
  const { error } = await admin.from('platform_settings').update({
    notification_email_enabled: enabled, notification_email_daily_limit: daily,
    notification_email_per_recipient_daily_limit: perRecipient,
  }).eq('id', true)
  expect(error).toBeNull()
}

async function quotedOrder() {
  const shop = await bagWorkshop()
  const { customer, request } = await openBagRequest({ deadline: inDays(12) })
  await matchEligible(request.id, shop.workshop.id)
  const quote = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, {
    p_materials: [{ material_id: shop.recovered.id, quantity: 3 }, { material_id: shop.fresh.id, quantity: 1 }],
  }))
  expect(quote.error).toBeNull()
  return { shop, customer, request, quote: quote.data! }
}

describe('notifications', () => {
  it('creates welcome, preferences and role-specific links on sign-up', async () => {
    const c = await newUser('customer')
    const a = await newUser('artisan')
    expect(await notes(c.client)).toMatchObject([{ type: 'welcome', link_path: '/app/requests/new' }])
    expect(await notes(a.client)).toMatchObject([{ type: 'welcome', link_path: '/app/workshop' }])
    const prefs = await c.client.from('notification_preferences').select('*').single()
    expect(prefs.data).toMatchObject({ email_enabled: true, verified_email: null })
  })

  it('notifies each party once through the full transaction, without blocking it', async () => {
    const { shop, customer, request, quote } = await quotedOrder()
    await matchEligible(request.id, shop.workshop.id) // rerun: no duplicate match notification
    const order = await customer.client.rpc('accept_quotation', { p_quotation_id: quote.id })
    expect(order.error).toBeNull()
    const id = order.data!.id
    for (const [fn, who] of [['respond_to_order', 'a'], ['start_order', 'a']] as const) {
      const args = fn === 'respond_to_order' ? { p_order_id: id, p_accept: true } : { p_order_id: id }
      expect((await (who === 'a' ? shop.artisan : customer).client.rpc(fn, args as never)).error).toBeNull()
    }
    expect((await shop.artisan.client.rpc('record_material_usage', {
      p_order_id: id, p_items: [{ material_id: shop.recovered.id, quantity_used: 3 }, { material_id: shop.fresh.id, quantity_used: 1 }],
    })).error).toBeNull()
    expect((await shop.artisan.client.rpc('mark_order_ready', { p_order_id: id })).error).toBeNull()
    expect((await customer.client.rpc('confirm_order_completion', { p_order_id: id })).error).toBeNull()

    const c = (await notes(customer.client)).map((n) => n.type)
    const a = (await notes(shop.artisan.client)).map((n) => n.type)
    expect(c).toEqual(['welcome', 'new_quotation', 'order_status', 'order_status', 'order_status'])
    expect(a).toEqual(['welcome', 'new_match', 'quotation_accepted', 'order_completed'])
    const quoteNote = (await notes(customer.client))[1]
    expect(quoteNote).toMatchObject({ link_path: `/app/requests/${request.id}`, title: 'New quotation received' })
    expect(quoteNote.body).toContain('UGX 240,000')
    // Unverified addresses never get business email.
    expect(await outbox(customer.user.id)).toHaveLength(0)
    expect(await outbox(shop.artisan.user.id)).toHaveLength(0)
  })

  it('keeps notifications private and read-only to their owner', async () => {
    const owner = await newUser('customer')
    const other = await newUser('customer')
    const mine = (await owner.client.from('notifications').select('id').single()).data!
    expect((await other.client.from('notifications').select('id').eq('id', mine.id)).data).toEqual([])
    expect((await other.client.rpc('mark_notifications_read', { p_ids: [mine.id] })).data).toBe(0)
    expect((await owner.client.from('notifications').insert({ user_id: owner.user.id, type: 'welcome', title: 'x', dedupe_key: 'x' })).error).not.toBeNull()
    expect((await owner.client.from('notifications').update({ title: 'hacked' }).eq('id', mine.id)).error).not.toBeNull()
    expect((await owner.client.from('notification_outbox').select('id')).error).not.toBeNull()
    expect((await owner.client.from('notification_email_verifications').select('user_id')).error).not.toBeNull()
    expect((await owner.client.from('notification_preferences').update({ verified_email: 'x@y.z' }).eq('user_id', owner.user.id)).error).not.toBeNull()
    expect((await owner.client.rpc('claim_notification_jobs', { p_limit: 5 })).error).not.toBeNull()
    expect((await owner.client.rpc('enqueue_deadline_reminders', {})).error).not.toBeNull()
    expect((await owner.client.rpc('mark_notifications_read', { p_ids: [mine.id] })).data).toBe(1)
    expect((await owner.client.rpc('mark_notifications_read', {})).data).toBe(0)
    const otherPrefs = await other.client.from('notification_preferences').update({ email_enabled: false }).eq('user_id', owner.user.id).select()
    expect(otherPrefs.data).toEqual([])
  })

  it('verifies email ownership, enforces the kill switch, quotas, opt-outs and safe retries', async () => {
    const { shop, customer, request } = await quotedOrder()
    await verifyEmail(customer)
    expect((await customer.client.rpc('request_notification_email_verification')).data).toBe(false)
    // A second quotation now queues an email for the verified customer.
    const q2 = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, {
      p_route: 'new_production', p_total_price_ugx: 280000, p_baseline_new_material_qty: null, p_baseline_unit: null,
      p_method: 'New canvas bags.', p_materials: [{ material_id: shop.fresh.id, quantity: 4 }],
    }))
    expect(q2.error).toBeNull()
    const job = (await outbox(customer.user.id)).find((j) => j.template === 'new_quotation')!
    expect(job.status).toBe('pending')

    await setEmail(false)
    expect((await admin.rpc('claim_notification_jobs', { p_limit: 10 })).data).toEqual([])
    try {
      await setEmail(true)
      // Concurrent workers never receive the same job.
      const [w1, w2] = await Promise.all([admin.rpc('claim_notification_jobs', { p_limit: 25 }), admin.rpc('claim_notification_jobs', { p_limit: 25 })])
      const claimed = [...w1.data!, ...w2.data!].filter((j) => j.id === job.id)
      expect(claimed).toHaveLength(1)
      expect(claimed[0].recipient).toBe(customer.email)
      // Transient failure backs off; success marks sent once.
      await admin.rpc('complete_notification_job', { p_id: job.id, p_ok: false, p_error: 'timeout' })
      let row = (await admin.from('notification_outbox').select('*').eq('id', job.id).single()).data!
      expect(row.status).toBe('pending')
      expect(new Date(row.next_attempt_at).getTime()).toBeGreaterThan(Date.now() + 60_000)
      await admin.from('notification_outbox').update({ next_attempt_at: new Date().toISOString() }).eq('id', job.id)
      const again = (await admin.rpc('claim_notification_jobs', { p_limit: 25 })).data!.filter((j) => j.id === job.id)
      expect(again[0].attempts).toBe(2)
      await admin.rpc('complete_notification_job', { p_id: job.id, p_ok: true })
      await admin.rpc('complete_notification_job', { p_id: job.id, p_ok: false, p_error: 'late duplicate' })
      row = (await admin.from('notification_outbox').select('*').eq('id', job.id).single()).data!
      expect(row).toMatchObject({ status: 'sent', attempts: 2 })

      // Per-recipient limit postpones instead of sending.
      await setEmail(true, 100, 1)
      await admin.rpc('enqueue_deadline_reminders', { p_today: inDays(10) }) // no live order yet: nothing
      const extra = await admin.from('notification_outbox').insert({ user_id: customer.user.id, template: 'order_status', dedupe_key: `t:${job.id}`, payload: {} }).select().single()
      expect((await admin.rpc('claim_notification_jobs', { p_limit: 25 })).data!.some((j) => j.id === extra.data!.id)).toBe(false)
      expect(new Date((await admin.from('notification_outbox').select('next_attempt_at').eq('id', extra.data!.id).single()).data!.next_attempt_at).getTime())
        .toBeGreaterThan(Date.now() + 30 * 60_000)

      // Opt-out at send time skips the job.
      await setEmail(true)
      await customer.client.from('notification_preferences').update({ email_enabled: false }).eq('user_id', customer.user.id)
      await admin.from('notification_outbox').update({ next_attempt_at: new Date().toISOString() }).eq('id', extra.data!.id)
      await admin.rpc('claim_notification_jobs', { p_limit: 25 })
      expect((await admin.from('notification_outbox').select('status').eq('id', extra.data!.id).single()).data!.status).toBe('skipped')
    } finally {
      await setEmail(false)
    }
  })

  it('skips opted-out categories at send time, ignores expired leases in quotas, and caps parallel claims', async () => {
    const c = await newUser('customer')
    await verifyEmail(c)
    const ins = async (template: 'order_status' | 'new_quotation', key: string) =>
      (await admin.from('notification_outbox').insert({ user_id: c.user.id, template, dedupe_key: `${key}:${c.user.id}`, payload: {} }).select().single()).data!
    try {
      await setEmail(true, 100, 2) // the verification email already used one of the two slots
      await c.client.from('notification_preferences').update({ email_order_status: false }).eq('user_id', c.user.id)
      const opted = await ins('order_status', 'cat')
      // A lease abandoned 11 minutes ago no longer uses this recipient's remaining slot.
      const stale = await ins('new_quotation', 'stale')
      await admin.from('notification_outbox').update({ status: 'sending', locked_at: new Date(Date.now() - 11 * 60_000).toISOString() }).eq('id', stale.id)
      const fresh = await ins('new_quotation', 'fresh')
      const [w1, w2] = await Promise.all([admin.rpc('claim_notification_jobs', { p_limit: 25 }), admin.rpc('claim_notification_jobs', { p_limit: 25 })])
      const mine = [...w1.data!, ...w2.data!].filter((j) => [opted.id, stale.id, fresh.id].includes(j.id))
      expect(mine).toHaveLength(1) // per-recipient cap holds across parallel workers
      expect((await admin.from('notification_outbox').select('status').eq('id', opted.id).single()).data!.status).toBe('skipped')
    } finally {
      await setEmail(false)
    }
  })

  it('a changed account email loses verification', async () => {
    const c = await newUser('customer')
    await verifyEmail(c)
    await admin.auth.admin.updateUserById(c.user.id, { email: `changed-${c.user.id}@example.test` })
    const { data } = await admin.rpc('_notification_email_verified' as never, { p_user: c.user.id } as never)
    expect(data).toBe(false)
  })

  it('sends deadline reminders and summaries on Kampala dates, once, and never empty', async () => {
    const { shop, customer, quote } = await quotedOrder()
    const order = (await customer.client.rpc('accept_quotation', { p_quotation_id: quote.id })).data!
    await shop.artisan.client.rpc('respond_to_order', { p_order_id: order.id, p_accept: true })
    await admin.rpc('enqueue_deadline_reminders', { p_today: inDays(10) })
    await admin.rpc('enqueue_deadline_reminders', { p_today: inDays(10) })
    await admin.rpc('enqueue_deadline_reminders', { p_today: inDays(12) })
    await admin.rpc('enqueue_deadline_reminders', { p_today: inDays(13) })
    await admin.rpc('enqueue_deadline_reminders', { p_today: inDays(14) })
    const reminders = (await notes(shop.artisan.client)).filter((n) => n.type === 'deadline_reminder').map((n) => n.title)
    expect(reminders).toEqual(['Deadline in 2 days', 'Deadline today', 'Order overdue'])
    expect((await notes(customer.client)).filter((n) => n.type === 'deadline_reminder')).toHaveLength(1)

    // Digest of yesterday's match notifications for a verified provider; none when empty.
    await verifyEmail(shop.artisan)
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Kampala' })
    const tomorrow = new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Africa/Kampala' })
    expect((await admin.rpc('enqueue_match_digests', { p_today: today })).error).toBeNull()
    const before = (await outbox(shop.artisan.user.id)).filter((j) => j.template === 'match_digest').length
    const { request: r2 } = await openBagRequest()
    await matchEligible(r2.id, shop.workshop.id)
    const { request: r3 } = await openBagRequest()
    await matchEligible(r3.id, shop.workshop.id)
    await admin.from('request_matches').update({ eligible: false }).eq('request_id', r3.id)
    await admin.rpc('enqueue_match_digests', { p_today: tomorrow })
    await admin.rpc('enqueue_match_digests', { p_today: tomorrow })
    const digests = (await outbox(shop.artisan.user.id)).filter((j) => j.template === 'match_digest')
    expect(digests.length - before).toBe(1)
    expect(JSON.stringify(digests.at(-1)!.payload)).toContain(r2.id)
    expect(JSON.stringify(digests.at(-1)!.payload)).not.toContain(r3.id)

    const empty = await newUser('artisan')
    await verifyEmail(empty)
    await admin.rpc('enqueue_match_digests', { p_today: tomorrow })
    await admin.rpc('enqueue_impact_summaries', { p_today: tomorrow })
    expect((await outbox(empty.user.id)).filter((j) => j.template !== 'verify_email')).toHaveLength(0)
    expect((await notes(empty.client)).filter((n) => n.type === 'impact_summary')).toHaveLength(0)
  })

  it('weekly impact summary uses confirmed impact only, keeps units separate and dedupes per week', async () => {
    const { shop, customer, quote } = await quotedOrder()
    const id = (await customer.client.rpc('accept_quotation', { p_quotation_id: quote.id })).data!.id
    await shop.artisan.client.rpc('respond_to_order', { p_order_id: id, p_accept: true })
    await shop.artisan.client.rpc('start_order', { p_order_id: id })
    await shop.artisan.client.rpc('record_material_usage', { p_order_id: id, p_items: [{ material_id: shop.recovered.id, quantity_used: 3 }, { material_id: shop.fresh.id, quantity_used: 1 }] })
    await shop.artisan.client.rpc('mark_order_ready', { p_order_id: id })
    const tomorrow = new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Africa/Kampala' })
    await admin.rpc('enqueue_impact_summaries', { p_today: tomorrow })
    expect((await notes(customer.client)).filter((n) => n.type === 'impact_summary')).toHaveLength(0)
    expect((await customer.client.rpc('confirm_order_completion', { p_order_id: id })).error).toBeNull()
    await admin.rpc('enqueue_impact_summaries', { p_today: tomorrow })
    await admin.rpc('enqueue_impact_summaries', { p_today: tomorrow })
    const cs = (await notes(customer.client)).filter((n) => n.type === 'impact_summary')
    const as = (await notes(shop.artisan.client)).filter((n) => n.type === 'impact_summary')
    expect(cs).toHaveLength(1)
    expect(as).toHaveLength(1)
    expect(cs[0].body).toMatch(/^1 completed order.*3 kg of recovered material used\.$/)
    expect(as[0].body).toContain('UGX 228,000 earned')
  })
})
