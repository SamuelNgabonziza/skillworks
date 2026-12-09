/**
 * End-to-end check of one complete circular transaction on a hosted project, using isolated,
 * temporary confirmed accounts (not the demo accounts) and a temporary demo-flagged workshop.
 * Runs: request → confirm → deterministic matching (Edge Function) → circular and conventional
 * quotations → acceptance with reservation → fulfilment → measured usage → completion, then checks
 * the persisted financial and material outcome. All records it created are deleted afterwards
 * unless KEEP=1.
 *
 *   SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... npm run verify:live
 */
import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '../src/types/database.types.ts'

const env = (n: string) => {
  const v = process.env[n]
  if (!v) throw new Error(`Missing environment variable ${n}`)
  return v
}
const url = env('SUPABASE_URL')
const opts = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient<Database>(url, env('SUPABASE_SERVICE_ROLE_KEY'), opts)
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
const tag = randomBytes(4).toString('hex')

function step(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
  if (!ok) {
    process.exitCode = 1
    throw new Error(`${name} failed`)
  }
}

const userIds: string[] = []
async function tempUser(role: 'customer' | 'artisan') {
  const email = `verify.${role}.${tag}@skillworks.example`
  const password = randomBytes(18).toString('base64url')
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: `Verification ${role} (demo)`, role },
  })
  if (error || !data.user) throw new Error(`create ${role}: ${error?.message}`)
  userIds.push(data.user.id)
  const client = createClient<Database>(url, env('SUPABASE_ANON_KEY'), opts)
  const signIn = await client.auth.signInWithPassword({ email, password })
  if (signIn.error) throw new Error(`sign-in ${role}: ${signIn.error.message}`)
  return { client, id: data.user.id }
}

let requestId: string | undefined
let workshopId: string | undefined
try {
  const customer = await tempUser('customer')
  const artisan = await tempUser('artisan')
  step('temporary confirmed accounts sign in', true)

  const ws = await artisan.client.from('workshops').insert({ owner_id: artisan.id, name: `Verification Stitch ${tag} (demo)`, location_district: 'Kampala' }).select().single()
  step('artisan creates workshop', !ws.error, ws.error?.message)
  workshopId = ws.data!.id
  await admin.from('workshops').update({ is_demo: true }).eq('id', workshopId)
  const cap = await artisan.client.from('workshop_capabilities').insert({
    workshop_id: workshopId, product_category: 'bags', service: 'production', weekly_capacity_units: 50,
    min_lead_time_days: 3, material_per_unit: 0.2, material_unit: 'kg',
  })
  step('artisan declares capability', !cap.error, cap.error?.message)
  const mats = await artisan.client.from('materials').insert([
    { workshop_id: workshopId, name: 'Recovered cotton canvas offcuts', material_type: 'cotton_canvas', condition: 'recovered', unit: 'kg', quantity_available: 3, quality_grade: 'A', suitable_for: ['bags'] },
    { workshop_id: workshopId, name: 'New cotton canvas', material_type: 'cotton_canvas', condition: 'new', unit: 'kg', quantity_available: 20, quality_grade: 'A', suitable_for: ['bags'] },
  ]).select()
  step('artisan records inventory', !mats.error, '3 kg recovered + 20 kg new canvas')
  const recovered = mats.data!.find((m) => m.condition === 'recovered')!
  const fresh = mats.data!.find((m) => m.condition === 'new')!

  const req = await customer.client.from('requests').insert({
    customer_id: customer.id, request_type: 'production', title: `Verification ${tag}: 20 branded reusable bags`, location_district: 'Kampala',
    raw_description: 'Twenty branded reusable tote bags; recovered fabric where possible.', product_category: 'bags', quantity: 20,
    required_materials: ['canvas'], material_preference: 'prefer_recovered', budget_ugx: 300000, deadline: day(21),
  }).select().single()
  step('customer creates request', !req.error, req.error?.message)
  requestId = req.data!.id
  const conf = await customer.client.rpc('confirm_request', { p_request_id: requestId })
  step('customer confirms requirements', !conf.error, conf.error?.message)

  const match = await customer.client.functions.invoke('match-request', { body: { request_id: requestId } })
  const { data: matches } = await customer.client.from('request_matches').select('route, eligible, score').eq('request_id', requestId).eq('workshop_id', workshopId)
  const eligible = (matches ?? []).filter((m) => m.eligible).map((m) => `${m.route} (${m.score})`)
  step('deterministic matching (Edge Function)', !match.error && eligible.length === 2, match.error?.message ?? eligible.join(', '))

  const base = { p_request_id: requestId, p_expected_completion_date: day(10), p_valid_until: day(7), p_assumptions: '' }
  const conventional = await artisan.client.rpc('submit_quotation', {
    ...base, p_route: 'new_production', p_total_price_ugx: 280000, p_method: 'New canvas', p_baseline_new_material_qty: null as unknown as number, p_baseline_unit: null as unknown as 'kg',
    p_materials: [{ material_id: fresh.id, quantity: 4 }],
  })
  const circular = await artisan.client.rpc('submit_quotation', {
    ...base, p_route: 'recovered_production', p_total_price_ugx: 240000, p_method: 'Recovered canvas topped up with new',
    p_baseline_new_material_qty: 4, p_baseline_unit: 'kg',
    p_materials: [{ material_id: recovered.id, quantity: 3 }, { material_id: fresh.id, quantity: 1 }],
  })
  step('artisan submits conventional and circular quotations', !conventional.error && !circular.error, conventional.error?.message ?? circular.error?.message ?? 'UGX 280,000 vs UGX 240,000')

  const order = await customer.client.rpc('accept_quotation', { p_quotation_id: circular.data!.id })
  step('customer accepts circular quotation', !order.error, order.error?.message)
  const orderId = order.data!.id
  const { data: reserved } = await admin.from('materials').select('condition, quantity_reserved').eq('workshop_id', workshopId)
  step('materials reserved atomically', reserved!.find((m) => m.condition === 'recovered')!.quantity_reserved === 3 && reserved!.find((m) => m.condition === 'new')!.quantity_reserved === 1, '3 kg recovered + 1 kg new')

  for (const [name, call] of [
    ['artisan accepts order', () => artisan.client.rpc('respond_to_order', { p_order_id: orderId, p_accept: true })],
    ['artisan starts work', () => artisan.client.rpc('start_order', { p_order_id: orderId })],
    ['artisan records measured usage', () => artisan.client.rpc('record_material_usage', { p_order_id: orderId, p_items: [{ material_id: recovered.id, quantity_used: 3 }, { material_id: fresh.id, quantity_used: 1 }] })],
    ['artisan marks order ready', () => artisan.client.rpc('mark_order_ready', { p_order_id: orderId })],
  ] as const) {
    const { error } = await call()
    step(name, !error, error?.message)
  }

  const impact = await customer.client.rpc('confirm_order_completion', { p_order_id: orderId })
  step('customer confirms completion', !impact.error, impact.error?.message)
  const ir = impact.data!
  const expected = {
    order_value_ugx: 240000, comparable_conventional_price_ugx: 280000, customer_savings_ugx: 40000, commission_ugx: 12000,
    artisan_proceeds_ugx: 228000, unit: 'kg', recovered_material_qty: 3, actual_new_material_qty: 1, baseline_new_material_qty: 4,
    new_material_reduction_qty: 3, new_material_reduction_pct: 75, provenance: 'measured',
  } as const
  const mismatches = Object.entries(expected).filter(([k, v]) => String((ir as Record<string, unknown>)[k]) !== String(v))
  step('persisted impact record matches measured outcome', mismatches.length === 0,
    mismatches.length ? JSON.stringify(mismatches.map(([k]) => [k, (ir as Record<string, unknown>)[k]])) : 'savings UGX 40,000 · commission UGX 12,000 · proceeds UGX 228,000 · 3 kg recovered, 1 kg new vs 4 kg baseline (75% less new material)')

  const { data: stock } = await admin.from('materials').select('condition, quantity_available, quantity_reserved').eq('workshop_id', workshopId)
  const rec = stock!.find((m) => m.condition === 'recovered')!
  const nw = stock!.find((m) => m.condition === 'new')!
  step('inventory decremented by measured use', rec.quantity_available === 0 && nw.quantity_available === 19 && rec.quantity_reserved === 0 && nw.quantity_reserved === 0, 'recovered 3 → 0 kg, new 20 → 19 kg, no reservations left')
  const { data: statuses } = await admin.from('requests').select('status').eq('id', requestId).single()
  const { data: finalOrder } = await customer.client.from('orders').select('status').eq('id', orderId).single()
  step('order and request completed', finalOrder?.status === 'completed' && statuses?.status === 'completed')
} finally {
  if (process.env.KEEP !== '1') {
    if (workshopId) {
      const { data: orders } = await admin.from('orders').select('id').eq('workshop_id', workshopId)
      const ids = (orders ?? []).map((o) => o.id)
      if (ids.length) {
        await admin.from('impact_records').delete().in('order_id', ids)
        await admin.from('orders').delete().in('id', ids)
      }
    }
    if (requestId) await admin.from('requests').delete().eq('id', requestId)
    for (const id of userIds) await admin.auth.admin.deleteUser(id)
    const { count } = await admin.from('profiles').select('id', { count: 'exact', head: true }).in('id', userIds)
    console.log(`${count === 0 ? 'PASS' : 'FAIL'}  cleanup — temporary accounts and records removed`)
    if (count !== 0) process.exitCode = 1
  }
}
