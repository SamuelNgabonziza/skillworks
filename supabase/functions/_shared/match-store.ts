// Shared loading and persistence helpers for the matching Edge Functions.
import type { SupabaseClient } from '@supabase/supabase-js'
import { ENGINE_VERSION, type MatchResult, type MatchWorkshop } from './matching.ts'

export const WORKSHOP_COLUMNS = 'id, name, location_district, offers_delivery, is_accepting_orders'
export const CAPABILITY_COLUMNS =
  'workshop_id, product_category, service, weekly_capacity_units, min_lead_time_days, material_per_unit, material_unit, specialties, max_length_cm, max_width_cm, max_height_cm'
export const MATERIAL_COLUMNS =
  'id, workshop_id, name, material_type, condition, unit, quantity_available, quantity_reserved, quality_grade, suitable_for, structural_suitable'

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>

export function toMatchWorkshops(workshops: Row[], capabilities: Row[], materials: Row[]): MatchWorkshop[] {
  return workshops.map((w) => ({
    ...(w as MatchWorkshop),
    capabilities: capabilities
      .filter((c) => c.workshop_id === w.id)
      .map((c) => ({ ...c, material_per_unit: c.material_per_unit === null ? null : Number(c.material_per_unit) })) as MatchWorkshop['capabilities'],
    materials: materials
      .filter((m) => m.workshop_id === w.id)
      .map((m) => ({ ...m, quantity_available: Number(m.quantity_available), quantity_reserved: Number(m.quantity_reserved) })) as MatchWorkshop['materials'],
  }))
}

export function toMatchRows(requestId: string, results: MatchResult[]) {
  const computedAt = new Date().toISOString()
  return results.map((r) => ({
    request_id: requestId,
    workshop_id: r.workshop_id,
    route: r.route,
    eligible: r.eligible,
    score: r.score,
    score_components: r.score_components,
    material_summary: r.material_summary,
    reasons: r.reasons,
    exclusion_reasons: r.exclusion_reasons,
    engine_version: ENGINE_VERSION,
    computed_at: computedAt,
  }))
}

export function saveMatchRows(admin: SupabaseClient, rows: ReturnType<typeof toMatchRows>) {
  return admin.from('request_matches').upsert(rows, { onConflict: 'request_id,workshop_id,route' })
}

const PAGE_SIZE = 1000

/** Reads every page of an ordered query, so results are not cut off at the API row limit. */
export async function selectAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1)
    if (error) return { data: null, error }
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE_SIZE) return { data: rows, error: null }
  }
}
