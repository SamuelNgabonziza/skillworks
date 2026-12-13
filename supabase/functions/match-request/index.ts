// Runs the deterministic matching engine for a customer's open request and stores the results.
import { ENGINE_VERSION, matchRequest } from '../_shared/matching.ts'
import { CAPABILITY_COLUMNS, MATERIAL_COLUMNS, WORKSHOP_COLUMNS, saveMatchRows, toMatchRows, toMatchWorkshops } from '../_shared/match-store.ts'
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
    auth.admin.from('workshops').select(WORKSHOP_COLUMNS),
    auth.admin.from('workshop_capabilities').select(CAPABILITY_COLUMNS),
    auth.admin.from('materials').select(MATERIAL_COLUMNS),
  ])
  const failed = workshops.error ?? capabilities.error ?? materials.error
  if (failed) return json({ error: 'Could not load workshop data' }, 500)

  const input = toMatchWorkshops(workshops.data, capabilities.data, materials.data)

  const results = matchRequest(
    { ...request, quantity: request.quantity, required_materials: request.required_materials ?? [] },
    input,
    todayIso(),
  )
  const rows = toMatchRows(requestId, results)
  if (rows.length) {
    const { error } = await saveMatchRows(auth.admin, rows)
    if (error) return json({ error: 'Could not save matches' }, 500)
  }
  // Remove options no longer evaluated (e.g. after a preference change).
  const keep = new Set(rows.map((r) => `${r.workshop_id}:${r.route}`))
  const { data: existing } = await auth.admin.from('request_matches').select('id, workshop_id, route').eq('request_id', requestId)
  const stale = (existing ?? []).filter((m) => !keep.has(`${m.workshop_id}:${m.route}`)).map((m) => m.id)
  if (stale.length) await auth.admin.from('request_matches').delete().in('id', stale)

  return json({ engine_version: ENGINE_VERSION, eligible: results.filter((r) => r.eligible).length, total: results.length })
})
