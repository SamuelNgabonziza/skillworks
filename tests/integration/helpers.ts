import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../src/types/database.types.ts'

export const SUPABASE_URL = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321'
export const ANON_KEY = process.env.SUPABASE_ANON_KEY ?? ''
export const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''

if (!ANON_KEY || !SERVICE_KEY) {
  throw new Error('Integration tests need SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY (local stack: `npm run test:integration`).')
}

export type Client = SupabaseClient<Database>

export const admin: Client = createClient<Database>(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})

export function anon(): Client {
  return createClient<Database>(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
}

const runId = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`
let counter = 0

export async function newUser(role: 'customer' | 'artisan', extraMeta: Record<string, unknown> = {}) {
  counter += 1
  const email = `it-${role}-${runId}-${counter}@example.test`
  const password = `Test-${randomUUID()}-Aa1!`
  const client = anon()
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: { data: { full_name: `Test ${role} ${counter}`, role, ...extraMeta } },
  })
  if (error || !data.user || !data.session) throw error ?? new Error('sign-up returned no session')
  return { client, user: data.user, email, password }
}
