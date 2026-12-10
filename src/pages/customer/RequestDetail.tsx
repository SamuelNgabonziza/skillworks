import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowRight, Bot, CheckCircle2, ListChecks, PencilLine, RefreshCw, Sparkles, Trophy, XCircle } from 'lucide-react'
import { supabase } from '../../services/supabase.ts'
import { check, commissionRate, errorMessage, invokeFunction, todayIso, useLoader } from '../../services/api.ts'
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Spinner } from '../../components/ui.tsx'
import { OrderStatus, RequestStatus, RouteBadge, categoryLabels, preferenceLabels } from '../../components/status.tsx'
import { RequirementsForm, pickRequirements, requirementProblems } from '../../components/RequirementsForm.tsx'
import { rankQuotations, type QuoteInput, type RankedQuote } from '../../domain/outcomes.ts'
import { requestUpdatePayload } from '../../domain/requestPayload.ts'
import { furnitureFeatureEnabled } from '../../config/features.ts'
import type { RequirementFields } from '../../types/requirements.ts'
import type { PlannedMaterial, ScoreComponents } from '../../../supabase/functions/_shared/matching.ts'
import type { Quotation, QuotationMaterial, RequestMatch, RequestRow, Workshop } from '../../types/app.ts'
import { formatDate, formatPercent, formatQuantity, formatUGX } from '../../utils/format.ts'

type WorkshopLite = Pick<Workshop, 'id' | 'name' | 'location_district' | 'offers_delivery'>

async function loadRequest(id: string) {
  const request = check(await supabase.from('requests').select('*').eq('id', id).single())
  const [quotations, matches, orders, rate] = await Promise.all([
    supabase.from('quotations').select('*').eq('request_id', id).order('created_at').then(check),
    supabase.from('request_matches').select('*').eq('request_id', id).then(check),
    supabase.from('orders').select('id, status, created_at').eq('request_id', id).order('created_at', { ascending: false }).then(check),
    commissionRate(),
  ])
  const quoteIds = quotations.map((q) => q.id)
  const workshopIds = [...new Set([...quotations.map((q) => q.workshop_id), ...matches.map((m) => m.workshop_id)])]
  const [materials, workshops] = await Promise.all([
    quoteIds.length ? supabase.from('quotation_materials').select('*').in('quotation_id', quoteIds).then(check) : Promise.resolve([] as QuotationMaterial[]),
    workshopIds.length ? supabase.from('workshops').select('id, name, location_district, offers_delivery').in('id', workshopIds).then(check) : Promise.resolve([] as WorkshopLite[]),
  ])
  return { request, quotations, matches, orders, rate, materials, workshops: Object.fromEntries(workshops.map((w) => [w.id, w])) as Record<string, WorkshopLite> }
}

export default function RequestDetail() {
  const { id = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const flash = (location.state ?? {}) as { extracted?: boolean; aiError?: string; manual?: boolean }
  const { data, error, loading, reload } = useLoader(() => loadRequest(id), [id])
  const [form, setForm] = useState<RequirementFields | null>(null)
  const [formKey, setFormKey] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(flash.aiError ?? null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (data) setForm(pickRequirements(data.request))
  }, [data])

  if (loading && !data) return <Spinner />
  if (error && !data) return <Alert kind="error" title="Could not load this request">{error}</Alert>
  if (!data || !form) return null
  const { request } = data
  const activeQuotes = data.quotations.filter((q) => q.status === 'submitted' || q.status === 'accepted')
  const editable = (request.status === 'draft' || request.status === 'open') && activeQuotes.length === 0
  const liveOrder = data.orders.find((o) => o.status !== 'rejected' && o.status !== 'cancelled')

  async function run(label: string, action: () => Promise<void>) {
    setBusy(label)
    setActionError(null)
    setNotice(null)
    try {
      await action()
    } catch (e) {
      setActionError(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const save = () => supabase.from('requests').update(requestUpdatePayload(form, furnitureFeatureEnabled)).eq('id', id).then(check)

  // Saving an open request discards its matches on the server, so matching runs again.
  const saveOnly = () => run('save', async () => {
    if (request.status === 'open') {
      const problems = requirementProblems(form)
      if (problems.length) throw new Error(problems.join('. '))
    }
    await save()
    if (request.status === 'open') await invokeFunction('match-request', { request_id: id })
    await reload()
    setNotice(request.status === 'open' ? 'Requirements saved and Service Providers re-matched.' : 'Requirements saved.')
  })

  const confirmAndMatch = () => run('confirm', async () => {
    const problems = requirementProblems(form)
    if (problems.length) throw new Error(problems.join('. '))
    await save()
    if (request.status === 'draft') check(await supabase.rpc('confirm_request', { p_request_id: id }))
    try {
      await invokeFunction('match-request', { request_id: id })
    } catch (e) {
      setActionError(`Your request is confirmed, but matching failed: ${errorMessage(e)} Use "Re-run matching" to try again.`)
    }
    await reload()
  })

  const rematch = () => run('match', async () => {
    await invokeFunction('match-request', { request_id: id })
    await reload()
  })

  const retryAi = () => run('ai', async () => {
    await save()
    try {
      await invokeFunction('extract-requirements', { request_id: id })
      await reload()
      setFormKey((k) => k + 1)
      setNotice('Requirements extracted. Review them before confirming.')
    } catch (e) {
      throw new Error(`${errorMessage(e)}`)
    }
  })

  const cancel = () => run('cancel', async () => {
    if (!window.confirm('Cancel this request? Service Providers will no longer be able to quote.')) return
    check(await supabase.rpc('cancel_request', { p_request_id: id }))
    await reload()
  })

  const accept = (quotationId: string) => run(`accept-${quotationId}`, async () => {
    const order = check(await supabase.rpc('accept_quotation', { p_quotation_id: quotationId }))
    navigate(`/app/orders/${order.id}`)
  })

  return (
    <>
      <PageHeader
        title={request.title}
        description={`Created ${formatDate(request.created_at)}`}
        actions={
          <>
            <RequestStatus status={request.status} />
            {(request.status === 'draft' || request.status === 'open') && (
              <Button variant="danger" onClick={cancel} loading={busy === 'cancel'} disabled={busy !== null}>
                <XCircle className="h-4 w-4" aria-hidden /> Cancel request
              </Button>
            )}
          </>
        }
      />
      <div className="flex flex-col gap-5">
        {actionError && <Alert kind="error" title={flash.aiError === actionError ? 'AI extraction unavailable' : undefined}>{actionError}{flash.aiError === actionError && ' You can fill in the requirements below yourself.'}</Alert>}
        {notice && <Alert kind="success">{notice}</Alert>}
        {liveOrder && (
          <Alert kind="info" title="Order placed">
            <Link to={`/app/orders/${liveOrder.id}`} className="inline-flex items-center gap-1 font-semibold underline">
              View order <ArrowRight className="h-3 w-3" aria-hidden />
            </Link>{' '}
            <OrderStatus status={liveOrder.status} />
          </Alert>
        )}

        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
              <ListChecks className="h-5 w-5 text-action" aria-hidden /> Requirements
            </h2>
            <AiProvenance request={request} />
          </div>
          <p className="mb-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
            <span className="font-medium">Your description:</span> {request.raw_description}
          </p>
          {request.missing_information.length > 0 && editable && (
            <div className="mb-4"><Alert kind="info" title="Missing information">{request.missing_information.join('; ')}</Alert></div>
          )}
          {request.image_observations.length > 0 && (
            <div className="mb-4"><Alert kind="info" title="Image observations (uncertain)">{request.image_observations.join('; ')}</Alert></div>
          )}
          {editable ? (
            <>
              <RequirementsForm key={formKey} value={form} onChange={setForm} disabled={busy !== null} />
              <div className="mt-5 flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                {request.status === 'draft' && (
                  <Button variant="ghost" onClick={retryAi} loading={busy === 'ai'} disabled={busy !== null}>
                    <Sparkles className="h-4 w-4" aria-hidden /> {request.ai_status === 'succeeded' ? 'Re-run AI extraction' : 'Try AI extraction'}
                  </Button>
                )}
                <Button variant="secondary" onClick={saveOnly} loading={busy === 'save'} disabled={busy !== null}>Save changes</Button>
                <Button onClick={confirmAndMatch} loading={busy === 'confirm'} disabled={busy !== null}>
                  <CheckCircle2 className="h-4 w-4" aria-hidden />
                  {request.status === 'draft' ? 'Confirm and find Service Providers' : 'Save and re-run matching'}
                </Button>
              </div>
            </>
          ) : (
            <RequirementSummary request={request} />
          )}
        </Card>

        {request.status !== 'draft' && (
          <MatchesSection matches={data.matches} workshops={data.workshops} canRematch={request.status === 'open'} onRematch={rematch} busy={busy === 'match'} />
        )}

        {request.status !== 'draft' && (
          <QuotationsSection
            request={request}
            quotations={data.quotations}
            materials={data.materials}
            workshops={data.workshops}
            rate={data.rate}
            canAccept={request.status === 'open'}
            busy={busy}
            onAccept={accept}
          />
        )}
      </div>
    </>
  )
}

function AiProvenance({ request }: { request: RequestRow }) {
  if (request.ai_status === 'succeeded')
    return <Badge tone="blue"><Bot className="mr-1 h-3 w-3" aria-hidden />Extracted by AI ({request.ai_model}) · confirmed by you</Badge>
  if (request.ai_status === 'failed') return <Badge tone="amber"><PencilLine className="mr-1 h-3 w-3" aria-hidden />AI unavailable · manual entry</Badge>
  return <Badge><PencilLine className="mr-1 h-3 w-3" aria-hidden />Entered manually</Badge>
}

function RequirementSummary({ request }: { request: RequestRow }) {
  const rows: Array<[string, string]> = [
    ['Type', request.request_type === 'repair' ? 'Repair' : 'Production'],
    ['Category', request.product_category ? categoryLabels[request.product_category] : 'Not set'],
    ['Product', request.product ?? 'Not set'],
    ['Quantity', request.quantity ? String(request.quantity) : 'Not set'],
    ['Dimensions', request.dimensions ?? 'Not set'],
    ...(furnitureFeatureEnabled && request.request_type === 'repair' ? [['Existing item for repair', request.existing_item_available ? 'Confirmed available' : 'Not confirmed'] as [string, string]] : []),
    ['Colour', request.colour ?? 'Not set'],
    ['Materials', request.required_materials.join(', ') || 'Not set'],
    ...(furnitureFeatureEnabled && request.product_category === 'furniture' ? [['Furniture skills', (request.required_specialties ?? []).join(', ').replace(/_/g, ' ') || 'No specific skill requested'] as [string, string]] : []),
    ['Preference', preferenceLabels[request.material_preference]],
    ['Budget', request.budget_ugx ? `${formatUGX(request.budget_ugx)}${request.budget_is_mandatory ? ' (hard limit)' : ''}` : 'Not set'],
    ['Deadline', formatDate(request.deadline)],
    ['District', request.location_district ?? 'Not set'],
    ['Special requirements', request.special_requirements ?? 'None'],
  ]
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt className="text-slate-500">{k}</dt>
          <dd className="font-medium text-ink">{v}</dd>
        </div>
      ))}
      <p className="text-xs text-slate-500 sm:col-span-2 lg:col-span-3">Requirements are locked once Service Providers have quoted, so quotations stay comparable.</p>
    </dl>
  )
}

function MatchesSection({ matches, workshops, canRematch, onRematch, busy }: { matches: RequestMatch[]; workshops: Record<string, WorkshopLite>; canRematch: boolean; onRematch: () => void; busy: boolean }) {
  const eligible = matches.filter((m) => m.eligible).sort((a, b) => Number(b.score) - Number(a.score))
  const excluded = matches.filter((m) => !m.eligible)
  return (
    <Card>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-ink">Preliminary matches</h2>
        {canRematch && <Button variant="secondary" onClick={onRematch} loading={busy}><RefreshCw className="h-4 w-4" aria-hidden /> Re-run matching</Button>}
      </div>
      <p className="mb-4 text-sm text-slate-600">
        Workshops that pass every hard requirement (capability, compatible materials, stock, capacity, deadline), ranked by
        35% cost, 35% resource conservation, 20% delivery and 10% location. These are not prices or commitments; matched Service Providers can now send quotations.
      </p>
      {eligible.length === 0 ? (
        <EmptyState icon={<ListChecks className="h-6 w-6" />} title="No suitable workshop yet" description="No workshop currently meets all hard requirements. Adjust your requirements or re-run matching later." />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {eligible.map((m) => {
            const c = m.score_components as unknown as ScoreComponents
            const planned = m.material_summary as unknown as PlannedMaterial[]
            return (
              <li key={m.id} className="rounded-lg border border-slate-200 p-4" data-testid="match">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-ink">{workshops[m.workshop_id]?.name ?? 'Workshop'}</p>
                    <RouteBadge route={m.route} />
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-bold text-forest">{Math.round(Number(m.score) * 100)}</p>
                    <p className="text-xs text-slate-500">match score</p>
                  </div>
                </div>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-700">
                  {m.reasons.map((r) => <li key={r}>{r}</li>)}
                </ul>
                {planned.length > 0 && c.needed_qty !== null && (
                  <p className="mt-2 text-xs text-slate-500">Estimated need {formatQuantity(c.needed_qty, c.unit)} based on the workshop's declared use per unit.</p>
                )}
                {c.missing.length > 0 && <p className="mt-1 text-xs text-slate-500">Scored neutrally: {c.missing.join('; ')}.</p>}
              </li>
            )
          })}
        </ul>
      )}
      {excluded.length > 0 && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-medium text-slate-700">Excluded options ({excluded.length})</summary>
          <ul className="mt-2 space-y-2">
            {excluded.map((m) => (
              <li key={m.id} className="rounded-lg bg-slate-50 p-3">
                <span className="font-medium text-ink">{workshops[m.workshop_id]?.name ?? 'Workshop'}</span> · <RouteBadge route={m.route} />
                <p className="mt-1 text-slate-600">{m.exclusion_reasons.join('; ')}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  )
}

function QuotationsSection(props: {
  request: RequestRow
  quotations: Quotation[]
  materials: QuotationMaterial[]
  workshops: Record<string, WorkshopLite>
  rate: number
  canAccept: boolean
  busy: string | null
  onAccept: (id: string) => void
}) {
  const { request, quotations, materials, workshops, rate } = props
  const ranked = useMemo(() => {
    const inputs: QuoteInput[] = quotations
      .filter((q) => q.status === 'submitted' || q.status === 'accepted')
      .map((q) => ({
        id: q.id,
        workshop_id: q.workshop_id,
        route: q.route,
        total_price_ugx: q.total_price_ugx,
        expected_completion_date: q.expected_completion_date,
        valid_until: q.valid_until,
        baseline_new_material_qty: q.baseline_new_material_qty === null ? null : Number(q.baseline_new_material_qty),
        baseline_unit: q.baseline_unit,
        materials: materials.filter((m) => m.quotation_id === q.id).map((m) => ({ condition: m.condition, unit: m.unit, quantity: Number(m.quantity) })),
        workshop_district: workshops[q.workshop_id]?.location_district ?? null,
        offers_delivery: workshops[q.workshop_id]?.offers_delivery ?? false,
      }))
    return rankQuotations(inputs, request, rate, todayIso())
  }, [quotations, materials, workshops, rate, request])
  const recommended = ranked.find((r) => r.eligible)?.quote.id

  return (
    <Card>
      <h2 className="mb-1 text-lg font-semibold text-ink">Quotations</h2>
      <p className="mb-4 text-sm text-slate-600">Confirmed prices from Service Providers, ranked with the same weights using real prices. Accepting one reserves the workshop's materials.</p>
      {ranked.length === 0 ? (
        <EmptyState icon={<Trophy className="h-6 w-6" />} title="No quotations yet" description="Matched Service Providers can now review your request and send quotations. This page updates when you refresh." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {ranked.map((r) => (
            <QuoteCard key={r.quote.id} r={r} source={quotations.find((q) => q.id === r.quote.id)!} workshop={workshops[r.quote.workshop_id]} recommended={r.quote.id === recommended} {...props} />
          ))}
        </div>
      )}
    </Card>
  )
}

function QuoteCard({ r, source, workshop, recommended, rate, canAccept, busy, onAccept, materials }: { r: RankedQuote; source: Quotation; workshop?: WorkshopLite; recommended: boolean; rate: number; canAccept: boolean; busy: string | null; onAccept: (id: string) => void; materials: QuotationMaterial[] }) {
  const o = r.outcome
  const lines = materials.filter((m) => m.quotation_id === source.id)
  return (
    <article className={`rounded-xl border p-4 ${recommended ? 'border-action ring-2 ring-mint' : 'border-slate-200'}`} data-testid="quotation">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-ink">{workshop?.name ?? 'Workshop'}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            <RouteBadge route={source.route} />
            {recommended && <Badge tone="green"><Trophy className="mr-1 h-3 w-3" aria-hidden />Recommended</Badge>}
            {source.status === 'accepted' && <Badge tone="blue">Accepted</Badge>}
            {r.exclusion && <Badge tone="red">{r.exclusion}</Badge>}
          </div>
        </div>
        <div className="text-right">
          <p className="text-xl font-bold text-ink">{formatUGX(source.total_price_ugx)}</p>
          {r.score !== null && <p className="text-xs text-slate-500">score {Math.round(r.score * 100)}</p>}
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <div><dt className="text-slate-500">Ready by</dt><dd className="font-medium">{formatDate(source.expected_completion_date)}</dd></div>
        <div><dt className="text-slate-500">Valid until</dt><dd className="font-medium">{formatDate(source.valid_until)}</dd></div>
        <div><dt className="text-slate-500">New material</dt><dd className="font-medium">{formatQuantity(o.new_qty, o.unit)}</dd></div>
        <div><dt className="text-slate-500">Recovered material</dt><dd className="font-medium">{formatQuantity(o.recovered_qty, o.unit)}</dd></div>
        {o.savings_ugx !== null && <div><dt className="text-slate-500">Estimated saving vs new-material quote</dt><dd className="font-semibold text-forest">{formatUGX(o.savings_ugx)}</dd></div>}
        {o.reduction_pct !== null && <div><dt className="text-slate-500">Estimated new-material reduction</dt><dd className="font-semibold text-forest">{formatPercent(o.reduction_pct)}</dd></div>}
      </dl>
      <p className="mt-3 text-sm text-slate-700"><span className="font-medium">Method:</span> {source.method}</p>
      {source.assumptions && <p className="mt-1 text-sm text-slate-700"><span className="font-medium">Assumptions:</span> {source.assumptions}</p>}
      {lines.length > 0 && (
        <ul className="mt-2 text-xs text-slate-600">
          {lines.map((l) => <li key={l.id}>{formatQuantity(Number(l.quantity), l.unit)} {l.condition} {l.material_type.replace(/_/g, ' ')}</li>)}
        </ul>
      )}
      <p className="mt-2 text-xs text-slate-500">
        Estimated platform commission is {formatPercent(rate * 100)} ({formatUGX(o.commission_ugx)}); estimated provider proceeds before costs are {formatUGX(o.artisan_proceeds_ugx)}. SkillWorks does not process payments.
        {o.reduction_pct === null && source.route !== 'repair' && ' No new-material baseline was provided, so a reduction is not claimed.'}
      </p>
      {canAccept && source.status === 'submitted' && (
        <Button className="mt-3 w-full" onClick={() => onAccept(source.id)} loading={busy === `accept-${source.id}`} disabled={busy !== null || !r.eligible}>
          Accept this quotation
        </Button>
      )}
    </article>
  )
}
