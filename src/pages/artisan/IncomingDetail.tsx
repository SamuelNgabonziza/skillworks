import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ClipboardCheck, Plus, Send, Trash2, Undo2 } from 'lucide-react'
import { useAuth } from '../../services/auth.tsx'
import { supabase } from '../../services/supabase.ts'
import { check, commissionRate, displayNames, errorMessage, todayIso, useLoader } from '../../services/api.ts'
import { Alert, Badge, Button, Card, Field, Input, PageHeader, Select, Spinner, Textarea } from '../../components/ui.tsx'
import { RouteBadge, categoryLabels, preferenceLabels, routeLabels } from '../../components/status.tsx'
import { commission } from '../../domain/outcomes.ts'
import { furnitureFeatureEnabled } from '../../config/features.ts'
import type { PlannedMaterial } from '../../../supabase/functions/_shared/matching.ts'
import type { Database } from '../../types/database.types.ts'
import { formatDate, formatQuantity, formatUGX } from '../../utils/format.ts'

type Enums = Database['public']['Enums']
type Line = { key: number; material_id: string; material_type: string; unit: Enums['material_unit']; quantity: string }

async function load(requestId: string, ownerId: string) {
  const workshop = check(await supabase.from('workshops').select('*').eq('owner_id', ownerId).single())
  const [request, matches, materials, quotations, rate] = await Promise.all([
    supabase.from('requests').select('*').eq('id', requestId).single().then(check),
    supabase.from('request_matches').select('*').eq('request_id', requestId).eq('workshop_id', workshop.id).eq('eligible', true).then(check),
    supabase.from('materials').select('*').eq('workshop_id', workshop.id).order('name').then(check),
    supabase.from('quotations').select('*').eq('request_id', requestId).eq('workshop_id', workshop.id).order('created_at').then(check),
    commissionRate(),
  ])
  const names = await displayNames([request.customer_id])
  return { workshop, request, matches, materials, quotations, rate, customerName: names[request.customer_id] ?? 'Customer' }
}

export default function IncomingDetail() {
  const { id = '' } = useParams()
  const { profile } = useAuth()
  const { data, error, loading, reload } = useLoader(() => load(id, profile!.id), [id, profile?.id])
  const [busy, setBusy] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  if (loading && !data) return <Spinner />
  if (error && !data) return <Alert kind="error" title="Request unavailable">{error}</Alert>
  if (!data) return null
  const { request } = data

  async function withdraw(quotationId: string) {
    setBusy(quotationId)
    setActionError(null)
    try {
      check(await supabase.rpc('withdraw_quotation', { p_quotation_id: quotationId }))
      await reload()
    } catch (e) {
      setActionError(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const facts: Array<[string, string]> = [
    ['Customer', data.customerName],
    ['Type', request.request_type === 'repair' ? 'Repair' : 'Production'],
    ['Category', request.product_category ? categoryLabels[request.product_category] : 'Not set'],
    ['Product', request.product ?? 'Not set'],
    ['Quantity', String(request.quantity ?? 'Not set')],
    ['Dimensions', request.dimensions ?? 'Not set'],
    ...(furnitureFeatureEnabled && request.request_type === 'repair' && request.product_category === 'furniture' ? [['Existing item for repair', request.existing_item_available ? 'Confirmed available' : 'Not confirmed'] as [string, string]] : []),
    ['Colour', request.colour ?? 'Not set'],
    ['Materials', request.required_materials.join(', ') || 'Not set'],
    ...(furnitureFeatureEnabled && request.product_category === 'furniture' ? [['Furniture skills', (request.required_specialties ?? []).join(', ').replace(/_/g, ' ') || 'No specific skill requested'] as [string, string]] : []),
    ['Preference', preferenceLabels[request.material_preference]],
    ['Budget', request.budget_ugx ? `${formatUGX(request.budget_ugx)}${request.budget_is_mandatory ? ' (hard limit)' : ''}` : 'Not set'],
    ['Deadline', formatDate(request.deadline)],
    ['District', request.location_district ?? 'Not set'],
  ]

  return (
    <>
      <PageHeader title={request.title} description={<Link to="/app/incoming" className="hover:underline">← Incoming requests</Link>} />
      <div className="flex flex-col gap-5">
        {actionError && <Alert kind="error">{actionError}</Alert>}
        <Card>
          <h2 className="mb-3 flex items-center gap-2 text-lg"><ClipboardCheck className="h-5 w-5 text-leaf" aria-hidden /> Customer requirements</h2>
          <p className="mb-4 rounded-2xl border border-slate-200/70 bg-app/70 p-3 text-sm text-slate-700">{request.raw_description}</p>
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {facts.map(([k, v]) => <div key={k}><dt className="text-slate-500">{k}</dt><dd className="font-medium text-ink">{v}</dd></div>)}
          </dl>
          {request.special_requirements && <p className="mt-3 text-sm"><span className="font-medium">Special requirements:</span> {request.special_requirements}</p>}
        </Card>

        {data.quotations.length > 0 && (
          <Card>
            <h2 className="mb-3 flex items-center gap-2 text-lg"><Send className="h-5 w-5 text-action" aria-hidden /> Your quotations</h2>
            <ul className="divide-y divide-slate-100">
              {data.quotations.map((q) => (
                <li key={q.id} className="flex flex-col gap-2 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <RouteBadge route={q.route} />
                    <span className="font-semibold">{formatUGX(q.total_price_ugx)}</span>
                    <span className="text-slate-600">ready {formatDate(q.expected_completion_date)}</span>
                    <Badge tone={q.status === 'submitted' ? 'blue' : q.status === 'accepted' ? 'green' : 'neutral'}>{q.status}</Badge>
                  </div>
                  {q.status === 'submitted' && request.status === 'open' && (
                    <Button variant="secondary" onClick={() => withdraw(q.id)} loading={busy === q.id}><Undo2 className="h-4 w-4" aria-hidden /> Withdraw</Button>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        )}

        {request.status === 'open' ? (
          <QuoteForm key={hasOpenRoute(data) ? 'open' : 'quoted'} data={data} onSubmitted={reload} />
        ) : (
          <Alert kind="info">This request is no longer open for quotations.</Alert>
        )}
      </div>
    </>
  )
}

/** Remounts the form when a withdrawn quotation frees a route, so it starts with that route selected. */
function hasOpenRoute(data: Awaited<ReturnType<typeof load>>) {
  const quoted = new Set(data.quotations.filter((q) => q.status === 'submitted').map((q) => q.route))
  return data.matches.some((m) => !quoted.has(m.route))
}

function QuoteForm({ data, onSubmitted }: { data: Awaited<ReturnType<typeof load>>; onSubmitted: () => Promise<void> }) {
  const quotedRoutes = new Set(data.quotations.filter((q) => q.status === 'submitted').map((q) => q.route))
  const routes = data.matches.map((m) => m.route).filter((r) => !quotedRoutes.has(r))
  const [route, setRoute] = useState<Enums['fulfilment_route'] | ''>(routes[0] ?? '')
  const match = data.matches.find((m) => m.route === route)
  const planned = useMemo(() => (match?.material_summary as unknown as PlannedMaterial[] | undefined) ?? [], [match])
  const neededQty = (match?.score_components as { needed_qty?: number | null; unit?: Enums['material_unit'] | null } | undefined) ?? {}
  const [lines, setLines] = useState<Line[]>(() => planned.map((p, i) => ({ key: i, material_id: p.material_id, material_type: p.material_type, unit: p.unit, quantity: String(p.planned_qty) })))
  const [price, setPrice] = useState('')
  const [completion, setCompletion] = useState('')
  const [validUntil, setValidUntil] = useState(() => new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10))
  const [method, setMethod] = useState('')
  const [assumptions, setAssumptions] = useState('')
  const [baseline, setBaseline] = useState(neededQty.needed_qty ? String(neededQty.needed_qty) : '')
  const [baselineUnit, setBaselineUnit] = useState<Enums['material_unit']>(neededQty.unit ?? 'kg')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [ok, setOk] = useState(false)
  const submissionInFlight = useRef(false)

  function changeRoute(r: Enums['fulfilment_route']) {
    setRoute(r)
    const m = data.matches.find((x) => x.route === r)
    const p = (m?.material_summary as unknown as PlannedMaterial[] | undefined) ?? []
    setLines(p.map((x, i) => ({ key: i, material_id: x.material_id, material_type: x.material_type, unit: x.unit, quantity: String(x.planned_qty) })))
    const c = (m?.score_components as { needed_qty?: number | null; unit?: Enums['material_unit'] | null } | undefined) ?? {}
    setBaseline(r === 'recovered_production' && c.needed_qty ? String(c.needed_qty) : '')
    if (c.unit) setBaselineUnit(c.unit)
  }

  if (ok) {
    return (
      <Card>
        <Alert kind="success" title="Quotation sent">The customer can now review your offer.</Alert>
        {routes.length > 0 ? (
          <Button className="mt-4" onClick={() => { changeRoute(routes[0]); setOk(false) }}>
            <Plus className="h-4 w-4" aria-hidden /> Add alternative quotation
          </Button>
        ) : <p className="mt-3 text-sm text-slate-600">You have quoted on every matched route.</p>}
      </Card>
    )
  }

  if (routes.length === 0)
    return <Alert kind="info">You have quoted on every route your workshop was matched for. Withdraw a quotation to revise it.</Alert>

  const priceNum = Number(price) || 0
  const fee = commission(priceNum, data.rate)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!route || submissionInFlight.current) return
    submissionInFlight.current = true
    setBusy(true)
    setErr(null)
    try {
      const materials = lines
        .filter((l) => Number(l.quantity) > 0)
        .map((l) => (l.material_id ? { material_id: l.material_id, quantity: Number(l.quantity) } : { material_type: l.material_type, unit: l.unit, condition: 'new', quantity: Number(l.quantity) }))
      const hasBaseline = route === 'recovered_production' && baseline !== ''
      check(await supabase.rpc('submit_quotation', {
        p_request_id: data.request.id,
        p_route: route,
        p_total_price_ugx: priceNum,
        p_expected_completion_date: completion,
        p_valid_until: validUntil,
        p_method: method.trim(),
        p_assumptions: assumptions.trim(),
        p_baseline_new_material_qty: (hasBaseline ? Number(baseline) : null) as number,
        p_baseline_unit: (hasBaseline ? baselineUnit : null) as Enums['material_unit'],
        p_materials: materials,
      }))
      setOk(true)
      await onSubmitted()
    } catch (e2) {
      setErr(errorMessage(e2))
    } finally {
      submissionInFlight.current = false
      setBusy(false)
    }
  }

  const freeOf = (id: string) => {
    const m = data.materials.find((x) => x.id === id)
    return m ? Number(m.quantity_available) - Number(m.quantity_reserved) : 0
  }

  return (
    <Card>
      <h2 className="mb-1 flex items-center gap-2 text-lg"><Send className="h-5 w-5 text-action" aria-hidden /> Send a quotation</h2>
      <p className="mb-4 text-sm text-slate-600">A firm offer. Inventory is reserved only if accepted. Where available, you can offer recovered and new-material options.</p>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {err && <div className="sm:col-span-2"><Alert kind="error">{err}</Alert></div>}
        <Field label="Route" htmlFor="q-route">
          <Select id="q-route" value={route} onChange={(e) => changeRoute(e.target.value as Enums['fulfilment_route'])}>
            {routes.map((r) => <option key={r} value={r}>{routeLabels[r]}</option>)}
          </Select>
        </Field>
        <Field label="Total price (UGX)" htmlFor="q-price" hint={priceNum > 0
          ? `Includes estimated platform commission of ${formatUGX(fee)}; estimated provider proceeds before costs: ${formatUGX(priceNum - fee)}. No payment is processed.`
          : 'Commission and provider proceeds are estimates; no payment is processed.'}>
          <Input id="q-price" type="number" min={1} required value={price} onChange={(e) => setPrice(e.target.value)} />
        </Field>
        <Field label="Expected completion" htmlFor="q-completion"><Input id="q-completion" type="date" min={todayIso()} max={data.request.deadline ?? undefined} required value={completion} onChange={(e) => setCompletion(e.target.value)} /></Field>
        <Field label="Valid until" htmlFor="q-valid"><Input id="q-valid" type="date" min={todayIso()} required value={validUntil} onChange={(e) => setValidUntil(e.target.value)} /></Field>
        <div className="sm:col-span-2"><Field label="Method" htmlFor="q-method"><Textarea id="q-method" required minLength={3} maxLength={2000} value={method} onChange={(e) => setMethod(e.target.value)} placeholder="How you will make or repair the item" /></Field></div>
        <div className="sm:col-span-2"><Field label="Assumptions (optional)" htmlFor="q-assumptions"><Input id="q-assumptions" maxLength={2000} value={assumptions} onChange={(e) => setAssumptions(e.target.value)} /></Field></div>

        {route !== 'repair' && (
          <fieldset className="sm:col-span-2 rounded-2xl border border-orange/15 bg-app/50 p-3">
            <legend className="px-1 text-sm font-extrabold text-forest">Materials</legend>
            <div className="flex flex-col gap-2">
              {lines.map((l, i) => (
                <div key={l.key} className="grid gap-2 sm:grid-cols-[1fr_8rem_auto] sm:items-end">
                  <Field label={`Material ${i + 1}`} htmlFor={`q-mat-${l.key}`}>
                    <Select id={`q-mat-${l.key}`} value={l.material_id} onChange={(e) => {
                      const m = data.materials.find((x) => x.id === e.target.value)
                      setLines(lines.map((x) => (x.key === l.key ? { ...x, material_id: e.target.value, material_type: m?.material_type ?? x.material_type, unit: m?.unit ?? x.unit } : x)))
                    }}>
                      <option value="">New material bought for this order</option>
                      {data.materials.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.condition}, grade {m.quality_grade}) · {formatQuantity(freeOf(m.id), m.unit)} free</option>)}
                    </Select>
                  </Field>
                  <Field label={`Quantity (${l.unit})`} htmlFor={`q-qty-${l.key}`}>
                    <Input id={`q-qty-${l.key}`} type="number" min={0.001} step="any" value={l.quantity} onChange={(e) => setLines(lines.map((x) => (x.key === l.key ? { ...x, quantity: e.target.value } : x)))} />
                  </Field>
                  <Button type="button" variant="danger" onClick={() => setLines(lines.filter((x) => x.key !== l.key))} aria-label={`Remove material ${i + 1}`}><Trash2 className="h-4 w-4" aria-hidden /></Button>
                  {!l.material_id && (
                    <div className="grid grid-cols-2 gap-2 sm:col-span-3">
                      <Input aria-label="Material type" value={l.material_type} onChange={(e) => setLines(lines.map((x) => (x.key === l.key ? { ...x, material_type: e.target.value } : x)))} placeholder="material type, e.g. cotton_canvas" />
                      <Select aria-label="Unit" value={l.unit} onChange={(e) => setLines(lines.map((x) => (x.key === l.key ? { ...x, unit: e.target.value as Enums['material_unit'] } : x)))}>
                        <option value="kg">kg</option><option value="m">m</option><option value="pieces">pieces</option>
                      </Select>
                    </div>
                  )}
                </div>
              ))}
              <Button type="button" variant="ghost" className="self-start" onClick={() => setLines([...lines, { key: Date.now(), material_id: '', material_type: '', unit: baselineUnit, quantity: '' }])}>
                <Plus className="h-4 w-4" aria-hidden /> Add material
              </Button>
            </div>
          </fieldset>
        )}

        {route === 'recovered_production' && (
          <div className="sm:col-span-2 grid gap-2 sm:grid-cols-[1fr_8rem]">
            <Field label="Conventional new-material baseline" htmlFor="q-baseline" hint="New material the same order would need without recovered material. Leave empty if unknown; no reduction will then be claimed.">
              <Input id="q-baseline" type="number" min={0} step="any" value={baseline} onChange={(e) => setBaseline(e.target.value)} />
            </Field>
            <Field label="Unit" htmlFor="q-baseline-unit">
              <Select id="q-baseline-unit" value={baselineUnit} onChange={(e) => setBaselineUnit(e.target.value as Enums['material_unit'])}><option value="kg">kg</option><option value="m">m</option><option value="pieces">pieces</option></Select>
            </Field>
          </div>
        )}

        <div className="sm:col-span-2 flex justify-end"><Button type="submit" loading={busy}><Send className="h-4 w-4" aria-hidden /> Send quotation</Button></div>
      </form>
    </Card>
  )
}
