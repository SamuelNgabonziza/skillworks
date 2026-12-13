/**
 * Removes accounts created by a live Playwright run (ids listed one per line in E2E_LIVE_USERS_FILE) and the
 * requests, orders and impact records they created. Never touches other accounts.
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... E2E_LIVE_USERS_FILE=... node scripts/cleanup-live-e2e.ts
 */
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '../src/types/database.types.ts'

const env = (n: string) => {
  const v = process.env[n]
  if (!v) throw new Error(`Missing environment variable ${n}`)
  return v
}
const admin = createClient<Database>(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
})
// Statuses whose quotation materials are still reserved (accepting reserves; cancel, reject and completion release).
const RESERVING_STATUSES = new Set<string>(['pending_acceptance', 'accepted', 'in_progress', 'ready_for_confirmation'])

function reservations(snapshot: unknown): Map<string, number> {
  const totals = new Map<string, number>()
  const materials = (snapshot as { materials?: { material_id?: string | null; quantity?: number | string }[] } | null)?.materials ?? []
  for (const m of materials) {
    if (!m.material_id) continue
    totals.set(m.material_id, (totals.get(m.material_id) ?? 0) + Number(m.quantity))
  }
  return totals
}

const userIds = readFileSync(env('E2E_LIVE_USERS_FILE'), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean)
if (userIds.length) {
  const { data: workshops } = await admin.from('workshops').select('id').in('owner_id', userIds)
  const workshopIds = (workshops ?? []).map((w) => w.id)
  const { data: requests } = await admin.from('requests').select('id').in('customer_id', userIds)
  const requestIds = (requests ?? []).map((r) => r.id)
  const orderFilter = [
    workshopIds.length ? `workshop_id.in.(${workshopIds.join(',')})` : null,
    requestIds.length ? `request_id.in.(${requestIds.join(',')})` : null,
  ].filter(Boolean).join(',')
  if (orderFilter) {
    const { data: orders } = await admin.from('orders').select('id, status, quotation_snapshot').or(orderFilter)
    const orderIds = (orders ?? []).map((o) => o.id)
    // An interrupted run can leave an order still holding stock; release it first, as cancelling would, so the
    // inventory guard lets the test workshop's materials be removed and any other workshop's stock is restored.
    for (const order of orders ?? []) {
      if (!RESERVING_STATUSES.has(order.status)) continue
      for (const [materialId, quantity] of reservations(order.quotation_snapshot)) {
        const { data: material } = await admin.from('materials').select('quantity_reserved').eq('id', materialId).maybeSingle()
        if (!material) continue
        const remaining = Math.max(Number(material.quantity_reserved) - quantity, 0)
        await admin.from('materials').update({ quantity_reserved: remaining }).eq('id', materialId)
      }
    }
    if (orderIds.length) {
      await admin.from('impact_records').delete().in('order_id', orderIds)
      await admin.from('orders').delete().in('id', orderIds)
    }
  }
  if (requestIds.length) await admin.from('requests').delete().in('id', requestIds)
  // Submitted quotations from a test workshop also lock its materials against deletion.
  if (workshopIds.length) await admin.from('quotations').delete().in('workshop_id', workshopIds)
  for (const id of userIds) await admin.auth.admin.deleteUser(id)
}
const { count } = await admin.from('profiles').select('id', { count: 'exact', head: true }).in('id', userIds.length ? userIds : ['00000000-0000-0000-0000-000000000000'])
console.log(`${count === 0 ? 'PASS' : 'FAIL'}  cleanup — ${userIds.length} live E2E accounts and their records removed`)
if (count !== 0) process.exitCode = 1
