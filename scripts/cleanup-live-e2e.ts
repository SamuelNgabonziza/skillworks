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
    const { data: orders } = await admin.from('orders').select('id').or(orderFilter)
    const orderIds = (orders ?? []).map((o) => o.id)
    if (orderIds.length) {
      await admin.from('impact_records').delete().in('order_id', orderIds)
      await admin.from('orders').delete().in('id', orderIds)
    }
  }
  if (requestIds.length) await admin.from('requests').delete().in('id', requestIds)
  for (const id of userIds) await admin.auth.admin.deleteUser(id)
}
const { count } = await admin.from('profiles').select('id', { count: 'exact', head: true }).in('id', userIds.length ? userIds : ['00000000-0000-0000-0000-000000000000'])
console.log(`${count === 0 ? 'PASS' : 'FAIL'}  cleanup — ${userIds.length} live E2E accounts and their records removed`)
if (count !== 0) process.exitCode = 1
