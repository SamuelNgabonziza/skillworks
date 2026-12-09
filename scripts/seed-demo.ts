/**
 * Creates or refreshes the confirmed demonstration accounts and the demo artisan workshop.
 * Run from a trusted machine only; it needs the service-role key, which must never reach the browser.
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *   DEMO_CUSTOMER_PASSWORD=... DEMO_ARTISAN_PASSWORD=... npm run seed:demo
 *
 * Idempotent: re-running resets passwords and, when the workshop has no live orders,
 * restores the demo inventory so the flagship transaction can be demonstrated again.
 * All rows are flagged is_demo and names are labelled "(demo)".
 */
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import type { Database } from '../src/types/database.types.ts'

const env = (name: string, fallback?: string) => {
  const v = process.env[name] ?? fallback
  if (!v) throw new Error(`Missing environment variable ${name}`)
  return v
}

const url = env('SUPABASE_URL')
const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY')
const accounts = {
  customer: {
    email: env('DEMO_CUSTOMER_EMAIL', 'demo.customer@skillworks.example'),
    password: env('DEMO_CUSTOMER_PASSWORD'),
    fullName: 'Grace Namutebi (demo)',
  },
  artisan: {
    email: env('DEMO_ARTISAN_EMAIL', 'demo.artisan@skillworks.example'),
    password: env('DEMO_ARTISAN_PASSWORD'),
    fullName: 'Moses Okello (demo)',
  },
} as const

for (const a of Object.values(accounts)) {
  if (a.password.length < 12) throw new Error('Demo passwords must be at least 12 characters')
}

const admin = createClient<Database>(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

function ok<T>(r: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (r.error) throw new Error(`${what}: ${r.error.message}`)
  return r.data as NonNullable<T>
}

function userOf(r: { data: { user: User | null }; error: { message: string } | null }, what: string): User {
  if (r.error || !r.data.user) throw new Error(`${what}: ${r.error?.message ?? 'no user returned'}`)
  return r.data.user
}

async function findUser(client: SupabaseClient<Database>, email: string) {
  for (let page = 1; ; page++) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    const hit = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())
    if (hit || data.users.length < 200) return hit ?? null
  }
}

async function upsertAccount(role: 'customer' | 'artisan') {
  const a = accounts[role]
  const metadata = { full_name: a.fullName, role }
  const existing = await findUser(admin, a.email)
  const user = existing
    ? userOf(await admin.auth.admin.updateUserById(existing.id, { password: a.password, email_confirm: true, user_metadata: metadata }), 'update user')
    : userOf(await admin.auth.admin.createUser({ email: a.email, password: a.password, email_confirm: true, user_metadata: metadata }), 'create user')
  ok(await admin.from('profiles').update({ full_name: a.fullName, location_district: 'Kampala', is_demo: true }).eq('id', user.id), 'profile')
  return user.id
}

async function seedWorkshop(ownerId: string) {
  const fields = {
    name: 'Nakawa Circular Stitch (demo)',
    description: 'Demo workshop: tailoring, bag making and repairs using recovered canvas and denim where suitable.',
    location_district: 'Kampala',
    location_detail: 'Nakawa',
    offers_delivery: true,
    is_accepting_orders: true,
    is_demo: true,
  }
  const existing = ok(await admin.from('workshops').select('id').eq('owner_id', ownerId).maybeSingle(), 'workshop lookup')
  const workshopId = existing
    ? (ok(await admin.from('workshops').update(fields).eq('id', existing.id).select('id').single(), 'workshop update')).id
    : (ok(await admin.from('workshops').insert({ owner_id: ownerId, ...fields }).select('id').single(), 'workshop insert')).id

  ok(await admin.from('workshop_capabilities').upsert([
    { workshop_id: workshopId, product_category: 'bags', service: 'production', weekly_capacity_units: 60, min_lead_time_days: 3,
      equipment: 'Industrial straight-stitch machine, screen-printing frame', material_per_unit: 0.2, material_unit: 'kg' },
    { workshop_id: workshopId, product_category: 'bags', service: 'repair', weekly_capacity_units: 30, min_lead_time_days: 1,
      equipment: 'Heavy-duty needles, rivets, zips' },
  ], { onConflict: 'workshop_id,product_category,service' }), 'capabilities')

  const live = ok(await admin.from('orders').select('id').eq('workshop_id', workshopId)
    .in('status', ['pending_acceptance', 'accepted', 'in_progress', 'ready_for_confirmation']), 'live orders')
  if (live.length > 0) {
    console.log(`Workshop has ${live.length} live order(s); inventory left unchanged.`)
    return
  }
  const inventory: Omit<Database['public']['Tables']['materials']['Insert'], 'workshop_id'>[] = [
    { name: 'Recovered cotton canvas offcuts (demo)', material_type: 'cotton_canvas', condition: 'recovered', unit: 'kg',
      quantity_available: 3, quality_grade: 'A', colour: 'navy', suitable_for: ['bags', 'accessories'],
      notes: 'Clean offcuts from a tent and awning workshop, sorted by colour.' },
    { name: 'New cotton canvas (demo)', material_type: 'cotton_canvas', condition: 'new', unit: 'kg',
      quantity_available: 20, quality_grade: 'A', colour: 'navy', suitable_for: ['bags', 'clothing', 'accessories'], notes: null },
  ]
  for (const m of inventory) {
    const row: Database['public']['Tables']['materials']['Insert'] = { ...m, workshop_id: workshopId, quantity_reserved: 0, provenance: 'declared', is_demo: true }
    const found = ok(await admin.from('materials').select('id').eq('workshop_id', workshopId).eq('name', m.name).maybeSingle(), 'material lookup')
    if (found) ok(await admin.from('materials').update(row).eq('id', found.id), 'material update')
    else ok(await admin.from('materials').insert(row), 'material insert')
  }
}

const customerId = await upsertAccount('customer')
const artisanId = await upsertAccount('artisan')
await seedWorkshop(artisanId)
console.log(`Demo accounts ready: ${accounts.customer.email} (customer ${customerId.slice(0, 8)}…), ${accounts.artisan.email} (artisan ${artisanId.slice(0, 8)}…)`)
