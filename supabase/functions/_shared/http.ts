// Shared HTTP helpers for Edge Functions (Deno).
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

/** Clients scoped to the caller (RLS applies) and a service client for validated server-side writes. */
export async function authenticate(req: Request): Promise<{ userId: string; user: SupabaseClient; admin: SupabaseClient } | Response> {
  const authorization = req.headers.get('Authorization')
  if (!authorization) return json({ error: 'Sign in required' }, 401)
  const url = Deno.env.get('SUPABASE_URL')!
  const user = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  })
  const { data, error } = await user.auth.getUser(authorization.replace(/^Bearer\s+/i, ''))
  if (error || !data.user) return json({ error: 'Sign in required' }, 401)
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  return { userId: data.user.id, user, admin }
}

export async function readRequestId(req: Request): Promise<string | null> {
  try {
    const body = await req.json()
    const id = typeof body?.request_id === 'string' ? body.request_id : null
    return id && /^[0-9a-f-]{36}$/i.test(id) ? id : null
  } catch {
    return null
  }
}
