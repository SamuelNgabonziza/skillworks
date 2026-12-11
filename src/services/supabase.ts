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
  if (typeof error === 'object' && error && 'message' in error) {
    const message = String((error as { message: unknown }).message)
    const normalized = message.toLowerCase()
    if (normalized.includes('email not confirmed')) return 'Confirm your email address before signing in.'
    if (normalized.includes('invalid login credentials')) return 'The email or password is incorrect.'
    if (normalized.includes('user already registered')) return 'An account already exists for this email. Sign in or reset your password.'
    if (normalized.includes('password') && normalized.includes('weak')) return 'Choose a stronger password with at least 8 characters.'
    if (normalized.includes('rate limit') || normalized.includes('too many')) return 'Too many attempts. Wait a moment and try again.'
    if (normalized.includes('network') || normalized.includes('fetch')) return 'Could not reach authentication. Check your connection and try again.'
    return message
  }
  return 'Something went wrong.'
}
