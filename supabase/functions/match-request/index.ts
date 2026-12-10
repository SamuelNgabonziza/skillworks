// Runs the deterministic matching engine for a customer's open request and stores the results.
import { ENGINE_VERSION, matchRequest, type MatchWorkshop } from '../_shared/matching.ts'
import { authenticate, corsHeaders, json, readRequestId, todayIso } from '../_shared/http.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const auth = await authenticate(req)
  if (auth instanceof Response) return auth
  const requestId = await readRequestId(req)
  if (!requestId) return json({ error: 'request_id is required' }, 400)

  const { data: request } = await auth.user.from('requests').select('*').eq('id', requestId).maybeSingle()
  if (!request || request.customer_id !== auth.userId) return json({ error: 'Request not found' }, 404)
  if (request.status !== 'open') return json({ error: 'Confirm the request before matching' }, 409)

  const [workshops, capabilities, materials] = await Promise.all([
    auth.admin.from('workshops').select('id, name, location_district, offers_delivery, is_accepting_orders'),
    auth.admin.from('workshop_capabilities').select('workshop_id, product_category, service, weekly_capacity_units, min_lead_time_days, material_per_unit, material_unit, specialties, max_length_cm, max_width_cm, max_height_cm'),
    auth.admin.from('materials').select('id, workshop_id, name, material_type, condition, unit, quantity_available, quantity_reserved, quality_grade, suitable_for, structural_suitable'),
  ])
  const failed = workshops.error ?? capabilities.error ?? materials.error
  if (failed) return json({ error: 'Could not load workshop data' }, 500)

  const input: MatchWorkshop[] = workshops.data.map((w) => ({
    ...w,
    capabilities: capabilities.data
      .filter((c) => c.workshop_id === w.id)
      .map((c) => ({ ...c, material_per_unit: c.material_per_unit === null ? null : Number(c.material_per_unit) })),
    materials: materials.data
      .filter((m) => m.workshop_id === w.id)
      .map((m) => ({ ...m, quantity_available: Number(m.quantity_available), quantity_reserved: Number(m.quantity_reserved) })),
  }))

  const results = matchRequest(
    { ...request, quantity: request.quantity, required_materials: request.required_materials ?? [] },
    input,
    todayIso(),
  )
  const rows = results.map((r) => ({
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
    computed_at: new Date().toISOString(),
  }))
  if (rows.length) {
    const { error } = await auth.admin.from('request_matches').upsert(rows, { onConflict: 'request_id,workshop_id,route' })
    if (error) return json({ error: 'Could not save matches' }, 500)
  }
  // Remove options no longer evaluated (e.g. after a preference change).
  const keep = new Set(rows.map((r) => `${r.workshop_id}:${r.route}`))
  const { data: existing } = await auth.admin.from('request_matches').select('id, workshop_id, route').eq('request_id', requestId)
  const stale = (existing ?? []).filter((m) => !keep.has(`${m.workshop_id}:${m.route}`)).map((m) => m.id)
  if (stale.length) await auth.admin.from('request_matches').delete().in('id', stale)

  return json({ engine_version: ENGINE_VERSION, eligible: results.filter((r) => r.eligible).length, total: results.length })
})
