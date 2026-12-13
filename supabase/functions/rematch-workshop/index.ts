// Re-evaluates the caller's workshop against every open request after the provider changes their workshop,
// capabilities or materials, so newly eligible requests appear without the customer re-running matching.
import { ENGINE_VERSION, matchRequest } from '../_shared/matching.ts'
import { CAPABILITY_COLUMNS, MATERIAL_COLUMNS, WORKSHOP_COLUMNS, saveMatchRows, selectAll, toMatchRows, toMatchWorkshops } from '../_shared/match-store.ts'
import { authenticate, corsHeaders, json, todayIso } from '../_shared/http.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const auth = await authenticate(req)
  if (auth instanceof Response) return auth

  const { data: workshop, error: workshopError } = await auth.admin.from('workshops').select(WORKSHOP_COLUMNS).eq('owner_id', auth.userId).maybeSingle()
  if (workshopError) return json({ error: 'Could not load workshop data' }, 500)
  if (!workshop) return json({ engine_version: ENGINE_VERSION, eligible: 0, updated: 0 })

  const [capabilities, materials, requests, existing, quoted] = await Promise.all([
    auth.admin.from('workshop_capabilities').select(CAPABILITY_COLUMNS).eq('workshop_id', workshop.id),
    auth.admin.from('materials').select(MATERIAL_COLUMNS).eq('workshop_id', workshop.id),
    selectAll((from, to) => auth.admin.from('requests').select('*').eq('status', 'open').order('id').range(from, to)),
    selectAll((from, to) => auth.admin.from('request_matches').select('id, request_id, route').eq('workshop_id', workshop.id).order('id').range(from, to)),
    auth.admin.from('quotations').select('request_id').eq('workshop_id', workshop.id).in('status', ['submitted', 'accepted']),
  ])
  const failed = capabilities.error ?? materials.error ?? requests.error ?? existing.error ?? quoted.error
  if (failed || !requests.data || !existing.data) return json({ error: 'Could not load workshop data' }, 500)

  const [input] = toMatchWorkshops([workshop], capabilities.data, materials.data)
  // A request this workshop has already quoted on keeps its current match, so the quotation stays reachable.
  const quotedIds = new Set(quoted.data.map((q) => q.request_id))
  const existingKeys = new Set(existing.data.map((m) => `${m.request_id}:${m.route}`))
  const today = todayIso()
  const rows: ReturnType<typeof toMatchRows> = []
  const evaluated = new Set<string>()
  for (const request of requests.data) {
    if (quotedIds.has(request.id)) continue
    const results = matchRequest({ ...request, required_materials: request.required_materials ?? [] }, [input], today)
    for (const row of toMatchRows(request.id, results)) {
      const key = `${row.request_id}:${row.route}`
      evaluated.add(key)
      // Only store new rows when eligible; refresh rows that already exist so lost eligibility is recorded.
      if (row.eligible || existingKeys.has(key)) rows.push(row)
    }
  }
  if (rows.length) {
    const { error } = await saveMatchRows(auth.admin, rows)
    if (error) return json({ error: 'Could not save matches' }, 500)
  }
  // A customer edit during this run clears the request's matches; drop rows computed from the old requirements.
  const readAt = new Map(requests.data.map((r) => [r.id as string, r.updated_at as string]))
  const written = [...new Set(rows.map((r) => r.request_id))]
  for (let i = 0; i < written.length; i += 100) {
    const { data: current, error } = await auth.admin.from('requests').select('id, status, updated_at').in('id', written.slice(i, i + 100))
    if (error) return json({ error: 'Could not verify matches' }, 500)
    const edited = current.filter((r) => r.status === 'open' && r.updated_at !== readAt.get(r.id)).map((r) => r.id)
    if (edited.length) await auth.admin.from('request_matches').delete().eq('workshop_id', workshop.id).in('request_id', edited)
  }
  const openIds = new Set(requests.data.map((r) => r.id))
  const stale = existing.data
    .filter((m) => openIds.has(m.request_id) && !quotedIds.has(m.request_id) && !evaluated.has(`${m.request_id}:${m.route}`))
    .map((m) => m.id)
  if (stale.length) await auth.admin.from('request_matches').delete().in('id', stale)

  return json({ engine_version: ENGINE_VERSION, eligible: rows.filter((r) => r.eligible).length, updated: rows.length })
})
