import { useCallback, useEffect, useState } from 'react'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './supabase.ts'

export function errorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message
  return 'Something went wrong. Please try again.'
}

/** Throws a readable Error for Supabase `{ error }` results. */
export function check<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message)
  return result.data as NonNullable<T>
}

/** Like `check`, for `.maybeSingle()` queries where no row is a valid result. */
export function checkMaybe<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message)
  return result.data
}

export async function invokeFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body })
  if (error) {
    let message = 'The service is unavailable right now.'
    if (error instanceof FunctionsHttpError) {
      try {
        message = (await error.context.json()).error ?? message
      } catch {
        // keep generic message
      }
    }
    throw new Error(message)
  }
  return data as T
}

let refreshing: Promise<void> | null = null
let refreshQueued = false

/**
 * Best-effort: re-evaluates the provider's workshop against open requests after a workshop, skill or stock change.
 * Runs one refresh at a time and coalesces saves made meanwhile into one follow-up, so an older snapshot never lands last.
 */
export function refreshWorkshopMatches(): Promise<void> {
  if (refreshing) {
    refreshQueued = true
    return refreshing
  }
  refreshing = (async () => {
    do {
      refreshQueued = false
      try {
        await invokeFunction('rematch-workshop', {})
      } catch (err) {
        console.warn('Could not refresh workshop matches', err)
      }
    } while (refreshQueued)
  })().finally(() => {
    refreshing = null
  })
  return refreshing
}

export async function displayNames(ids: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))]
  if (unique.length === 0) return {}
  const rows = check(await supabase.rpc('get_display_names', { p_ids: unique }))
  return Object.fromEntries((rows ?? []).map((r) => [r.id, r.full_name]))
}

export async function commissionRate(): Promise<number> {
  const row = checkMaybe(await supabase.from('platform_settings').select('commission_rate').maybeSingle())
  return row ? Number(row.commission_rate) : 0.05
}

export function todayIso(): string {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

/** Loads data on mount and whenever `deps` change; `reload` re-runs the loader. */
export function useLoader<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps)
  const reload = useCallback(async () => {
    try {
      const data = await run()
      setState({ data, error: null, loading: false })
    } catch (e) {
      setState((s) => ({ ...s, error: errorMessage(e), loading: false }))
    }
  }, [run])
  useEffect(() => {
    setState((s) => ({ ...s, loading: true }))
    void reload()
  }, [reload])
  return { ...state, reload }
}
