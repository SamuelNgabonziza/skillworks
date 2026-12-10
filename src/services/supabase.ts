import { createClient } from '@supabase/supabase-js'
import type { Database } from '../types/database.types.ts'
import { hasSupabaseConfig } from './supabaseConfig.ts'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabaseConfigured = hasSupabaseConfig(url, anonKey)

export const supabase = createClient<Database>(url ?? 'http://localhost:54321', anonKey ?? 'missing-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})

export function errorMessage(error: unknown): string {
  if (!error) return 'Something went wrong.'
  if (typeof error === 'string') return error
  if (typeof error === 'object' && error && 'message' in error) return String((error as { message: unknown }).message)
  return 'Something went wrong.'
}
