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

async function must(query: PromiseLike<{ error: unknown }>) {
  const { error } = await query
  if (error) throw error
}

// Compare-and-set so a reservation made concurrently by a live order is never overwritten.
async function release(materialId: string, quantity: number) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: material, error } = await admin.from('materials').select('quantity_reserved').eq('id', materialId).maybeSingle()
    if (error) throw error
    if (!material) return
    const { data: updated, error: updateError } = await admin.from('materials')
      .update({ quantity_reserved: Math.max(Number(material.quantity_reserved) - quantity, 0) })
      .eq('id', materialId).eq('quantity_reserved', material.quantity_reserved).select('id')
    if (updateError) throw updateError
    if (updated.length) return
  }
  throw new Error(`Could not release ${quantity} reserved on material ${materialId}`)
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
    const { data: orders, error } = await admin.from('orders').select('id, status, quotation_snapshot').or(orderFilter)
    if (error) throw error
    // An interrupted run can leave an order still holding stock. Delete the order first, then release its stock as
    // cancelling would: a crash in between leaves stock over-reserved (cleanup reports FAIL) but never released twice.
    for (const order of orders ?? []) {
      await must(admin.from('impact_records').delete().eq('order_id', order.id))
      await must(admin.from('orders').delete().eq('id', order.id))
      if (!RESERVING_STATUSES.has(order.status)) continue
      for (const [materialId, quantity] of reservations(order.quotation_snapshot)) await release(materialId, quantity)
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
