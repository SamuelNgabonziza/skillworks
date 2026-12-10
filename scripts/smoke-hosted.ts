/**
 * Pre-demo smoke test against a hosted project, using the demo accounts created by seed-demo.ts.
 * Exercises: sign-in, request creation, live Gemini extraction, confirmation, matching and a quotation.
 * It then deletes the request it created (service role), leaving demo data unchanged.
 *
 *   SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... \
 *   DEMO_CUSTOMER_EMAIL=... DEMO_CUSTOMER_PASSWORD=... \
 *   DEMO_ARTISAN_EMAIL=... DEMO_ARTISAN_PASSWORD=... npm run smoke:hosted
 */
import { createClient } from '@supabase/supabase-js'
import type { Database } from '../src/types/database.types.ts'

const env = (n: string, d?: string) => {
  const v = process.env[n] ?? d
  if (!v) throw new Error(`Missing environment variable ${n}`)
  return v
}
const url = env('SUPABASE_URL')
const anon = env('SUPABASE_ANON_KEY')
const opts = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient<Database>(url, env('SUPABASE_SERVICE_ROLE_KEY'), opts)

async function signIn(email: string, password: string) {
  const c = createClient<Database>(url, anon, opts)
  const { error } = await c.auth.signInWithPassword({ email, password })
  if (error) throw new Error('Demo account sign-in failed; check the privately configured account values.')
  return c
}
function step(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
  if (!ok) process.exitCode = 1
}

const customer = await signIn(env('DEMO_CUSTOMER_EMAIL'), env('DEMO_CUSTOMER_PASSWORD'))
const artisan = await signIn(env('DEMO_ARTISAN_EMAIL'), env('DEMO_ARTISAN_PASSWORD'))
const { data: me } = await customer.auth.getUser()
step('demo accounts sign in', Boolean(me.user))

const created = await customer.from('requests').insert({
  customer_id: me.user!.id, request_type: 'production', title: 'Smoke test: 20 branded reusable bags', location_district: 'Kampala',
  raw_description: 'I need 20 navy tote bags with our logo printed on them for a conference. Recovered canvas is preferred. Budget about UGX 260,000. Needed in about three weeks.',
}).select('id').single()
step('customer creates request', !created.error, created.error?.message)
const requestId = created.data!.id

try {
  const ai = await customer.functions.invoke('extract-requirements', { body: { request_id: requestId } })
  const { data: extracted } = await customer.from('requests').select('*').eq('id', requestId).single()
  step('Gemini extraction', !ai.error && extracted?.ai_status === 'succeeded',
    ai.error ? ai.error.message : `${extracted?.ai_model}: ${extracted?.quantity} × ${extracted?.product_category}, materials ${JSON.stringify(extracted?.required_materials)}`)

  const fix = await customer.from('requests').update({
    product_category: 'bags', quantity: 20, required_materials: ['canvas'], material_preference: 'prefer_recovered',
    deadline: new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10),
  }).eq('id', requestId)
  step('customer confirms/corrects fields', !fix.error, fix.error?.message)
  const conf = await customer.rpc('confirm_request', { p_request_id: requestId })
  step('confirm_request', !conf.error, conf.error?.message)

  const match = await customer.functions.invoke('match-request', { body: { request_id: requestId } })
  const { data: matches } = await customer.from('request_matches').select('route, eligible, workshop_id').eq('request_id', requestId)
  const eligible = (matches ?? []).filter((m) => m.eligible)
  step('deterministic matching', !match.error && eligible.length > 0, match.error ? match.error.message : `${eligible.length} eligible route(s): ${eligible.map((m) => m.route).join(', ')}`)

  const rec = eligible.find((m) => m.route === 'recovered_production')
  if (rec) {
    const { data: mats } = await artisan.from('materials').select('id, condition').eq('workshop_id', rec.workshop_id)
    const recovered = mats?.find((m) => m.condition === 'recovered')
    const fresh = mats?.find((m) => m.condition === 'new')
    const q = await artisan.rpc('submit_quotation', {
      p_request_id: requestId, p_route: 'recovered_production', p_total_price_ugx: 240000,
      p_expected_completion_date: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10),
      p_valid_until: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
      p_method: 'Smoke test', p_assumptions: '', p_baseline_new_material_qty: 4, p_baseline_unit: 'kg',
      p_materials: [
        { material_id: recovered?.id, condition: 'recovered', material_type: 'cotton_canvas', quantity: 3, unit: 'kg' },
        { material_id: fresh?.id, condition: 'new', material_type: 'cotton_canvas', quantity: 1, unit: 'kg' },
      ],
    })
    step('artisan submits quotation', !q.error, q.error?.message)
    const names = await artisan.rpc('get_display_names', { p_ids: [me.user!.id] })
    const phone = await artisan.from('profiles').select('phone').eq('id', me.user!.id)
    step('artisan sees customer name only', !names.error && (names.data?.length ?? 0) === 1 && (phone.data?.length ?? 0) === 0)
  } else step('demo workshop offers recovered route', false)
} finally {
  const del = await admin.from('requests').delete().eq('id', requestId)
  step('cleanup', !del.error, del.error?.message)
}
