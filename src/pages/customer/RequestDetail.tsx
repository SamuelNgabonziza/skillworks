import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowRight, Bot, CheckCircle2, ListChecks, PencilLine, RefreshCw, Sparkles, Trophy, XCircle } from 'lucide-react'
import { supabase } from '../../services/supabase.ts'
import { check, commissionRate, errorMessage, invokeFunction, todayIso, useLoader } from '../../services/api.ts'
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Spinner } from '../../components/ui.tsx'
import { ConfirmDialog } from '../../components/ConfirmDialog.tsx'
import { OrderStatus, RequestStatus, RouteBadge, categoryLabels, preferenceLabels } from '../../components/status.tsx'
import { RequirementsForm, pickRequirements, requirementProblems } from '../../components/RequirementsForm.tsx'
import { rankQuotations, type QuoteInput, type RankedQuote } from '../../domain/outcomes.ts'
import { requestUpdatePayload } from '../../domain/requestPayload.ts'
import { remainingMissingInformation } from '../../domain/requestReview.ts'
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
  const [editing, setEditing] = useState(false)
  const [confirmation, setConfirmation] = useState<{ title: string; description: string; confirmLabel: string; action: () => Promise<void> } | null>(null)
  const actionInFlight = useRef(false)

  useEffect(() => {
    if (data) {
      setForm(pickRequirements(data.request))
      setEditing(data.request.status === 'draft' || !data.request.requirements_confirmed_at)
    }
  }, [data])

  if (loading && !data) return <Spinner />
  if (error && !data) return <Alert kind="error" title="Could not load this request">{error}</Alert>
  if (!data || !form) return null
  const { request } = data
  const activeQuotes = data.quotations.filter((q) => q.status === 'submitted' || q.status === 'accepted')
  const availableQuotes = data.quotations.filter((q) => q.status === 'submitted')
  const editable = (request.status === 'draft' || request.status === 'open') && activeQuotes.length === 0
  const editorOpen = editable && (editing || request.status === 'draft' || !request.requirements_confirmed_at)
  const hasChanges = JSON.stringify(pickRequirements(request)) !== JSON.stringify(form)
  const problems = requirementProblems(form)
  const liveOrder = data.orders.find((o) => o.status !== 'rejected' && o.status !== 'cancelled')

  async function run(label: string, action: () => Promise<void>) {
    if (actionInFlight.current) return
    actionInFlight.current = true
    setBusy(label)
    setActionError(null)
    setNotice(null)
    try {
      await action()
    } catch (e) {
      setActionError(errorMessage(e))
    } finally {
      actionInFlight.current = false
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
    check(await supabase.rpc('cancel_request', { p_request_id: id }))
    await reload()
    setConfirmation(null)
  })

  const accept = (quotationId: string) => run(`accept-${quotationId}`, async () => {
    const order = check(await supabase.rpc('accept_quotation', { p_quotation_id: quotationId }))
    setConfirmation(null)
    navigate(`/app/orders/${order.id}`)
  })

  const askToCancel = () => setConfirmation({
    title: 'Cancel this request?',
    description: 'Service Providers will no longer be able to submit quotations for it.',
    confirmLabel: 'Cancel request',
    action: cancel,
  })

  const askToConfirmRequest = () => setConfirmation({
    title: 'Share this request with Service Providers?',
    description: 'Your confirmed requirements will be matched against workshop skills and available materials. They will be locked once a quotation is submitted.',
    confirmLabel: 'Confirm and find providers',
    action: confirmAndMatch,
  })

  const askToAccept = (quotationId: string) => {
    const quote = data.quotations.find((item) => item.id === quotationId)
    if (!quote) return
    setConfirmation({
      title: 'Accept this quotation?',
      description: `${data.workshops[quote.workshop_id]?.name ?? 'This Service Provider'} will be booked for ${formatUGX(quote.total_price_ugx)}. Accepting reserves the quoted materials and creates an order.`,
      confirmLabel: 'Accept quotation',
      action: () => accept(quotationId),
    })
  }
  const missingInformation = remainingMissingInformation(request.missing_information, form)

  return (
    <>
      <PageHeader
        title={request.title}
        description={`Created ${formatDate(request.created_at)}`}
        actions={
          <>
            <RequestStatus status={request.status} />
            {(request.status === 'draft' || request.status === 'open') && (
              <Button variant="danger" onClick={askToCancel} disabled={busy !== null}>
                <XCircle className="h-4 w-4" aria-hidden /> Cancel request
              </Button>
            )}
          </>
        }
      />
      <div className="flex flex-col gap-5">
        {actionError && <Alert kind="error" title={flash.aiError === actionError ? 'AI extraction unavailable' : undefined}>{actionError}{flash.aiError === actionError && ' You can fill in the requirements below yourself.'}</Alert>}
        {notice && <Alert kind="success">{notice}</Alert>}
        {availableQuotes.length > 0 && (
          <Card className="flex flex-wrap items-center justify-between gap-3 border-leaf bg-mint/50 py-3">
            <div>
              <p className="font-extrabold text-forest">{availableQuotes.length} quotation{availableQuotes.length === 1 ? '' : 's'} ready to compare</p>
              <p className="text-xs text-slate-600">View price, timing and materials without scrolling through the full request.</p>
            </div>
            <a href="#quotations" className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-action px-3 py-2 text-sm font-extrabold text-white shadow-sm hover:bg-action-dark">
              Compare quotations <ArrowRight className="h-4 w-4" aria-hidden />
            </a>
          </Card>
        )}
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
            <h2 className="flex items-center gap-2 text-lg">
              <ListChecks className="h-5 w-5 text-action" aria-hidden /> Requirements
            </h2>
            <AiProvenance request={request} />
          </div>
          <p className="mb-4 rounded-2xl border border-slate-200/70 bg-app/70 p-3 text-sm text-slate-700">
            <span className="font-medium">Your description:</span> {request.raw_description}
          </p>
          {missingInformation.length > 0 && editorOpen && (
            <div className="mb-4"><Alert kind="info" title="Still needed">{missingInformation.join('; ')}</Alert></div>
          )}
          {request.image_observations.length > 0 && editorOpen && (
            <details className="mb-4 rounded-2xl border border-leaf/20 bg-white/70 px-3 py-2 text-sm">
              <summary className="cursor-pointer font-semibold text-slate-700">Image observations (uncertain)</summary>
              <p className="mt-2 text-slate-600">{request.image_observations.join('; ')}</p>
            </details>
          )}
          {editorOpen ? (
            <>
              {request.status === 'open' && <p className="mb-2 text-xs text-slate-600">Changes will refresh your preliminary matches. Requirements lock when a Service Provider submits a quotation.</p>}
              <RequirementsForm key={formKey} value={form} onChange={setForm} disabled={busy !== null} />
              {problems.length > 0 && <Alert kind="info" title="Complete required details">{problems.join('. ')}</Alert>}
              <div className="mt-5 flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                {request.status === 'open' && (
                  <Button variant="ghost" onClick={() => { setForm(pickRequirements(request)); setEditing(false) }} disabled={busy !== null}>Discard edits</Button>
                )}
                {request.status === 'draft' && (
                  <Button variant="ghost" onClick={retryAi} loading={busy === 'ai'} disabled={busy !== null}>
                    <Sparkles className="h-4 w-4" aria-hidden /> {request.ai_status === 'succeeded' ? 'Re-run AI extraction' : 'Try AI extraction'}
                  </Button>
                )}
                {hasChanges && <Button variant="secondary" onClick={saveOnly} loading={busy === 'save'} disabled={busy !== null}>Save changes</Button>}
                <Button onClick={request.status === 'draft' ? askToConfirmRequest : confirmAndMatch} loading={busy === 'confirm'} disabled={busy !== null || (request.status !== 'draft' && !hasChanges) || problems.length > 0}>
                  <CheckCircle2 className="h-4 w-4" aria-hidden />
                  {request.status === 'draft' ? 'Confirm and find Service Providers' : hasChanges ? 'Save and re-run matching' : 'Update matching'}
                </Button>
              </div>
            </>
          ) : (
            <div>
              {editable && <div className="mb-3 flex justify-end"><Button variant="secondary" onClick={() => setEditing(true)}><PencilLine className="h-4 w-4" aria-hidden /> Edit requirements</Button></div>}
              <RequirementSummary request={request} />
            </div>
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
            onAccept={askToAccept}
          />
        )}
      </div>
      <ConfirmDialog
        open={confirmation !== null}
        title={confirmation?.title ?? ''}
        description={confirmation?.description ?? ''}
        confirmLabel={confirmation?.confirmLabel ?? 'Confirm'}
        busy={busy === 'cancel' || busy === 'confirm' || Boolean(busy?.startsWith('accept-'))}
        onCancel={() => setConfirmation(null)}
        onConfirm={() => { if (confirmation) void confirmation.action().finally(() => setConfirmation(null)) }}
      />
    </>
  )
}

function AiProvenance({ request }: { request: RequestRow }) {
  if (request.ai_status === 'succeeded') {
    const confirmed = Boolean(request.requirements_confirmed_at)
    return <Badge tone={confirmed ? 'blue' : 'amber'}><Bot className="mr-1 h-3 w-3" aria-hidden />{confirmed ? 'AI-assisted · confirmed by you' : `AI draft · review required${request.ai_model ? ` (${request.ai_model})` : ''}`}</Badge>
  }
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
    ...(furnitureFeatureEnabled && request.request_type === 'repair' && request.product_category === 'furniture' ? [['Existing item for repair', request.existing_item_available ? 'Confirmed available' : 'Not confirmed'] as [string, string]] : []),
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
        <div key={k} className="rounded-xl bg-slate-50/80 px-3 py-2">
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
    <Card className="border-leaf/15 bg-white/90">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg"><ListChecks className="h-5 w-5 text-leaf" aria-hidden /> Preliminary matches</h2>
        {canRematch && <Button variant="secondary" onClick={onRematch} loading={busy}><RefreshCw className="h-4 w-4" aria-hidden /> Re-run matching</Button>}
      </div>
      <p className="mb-2 text-sm text-slate-600">Early suitability results—not quotations or commitments. Matching checks capabilities, materials, stock, capacity and timing.</p>
      <details className="mb-4 text-sm text-slate-600">
        <summary className="cursor-pointer font-semibold text-forest">How matching works</summary>
        <p className="mt-2">Eligible workshops are ranked by 35% cost, 35% resource conservation, 20% delivery and 10% location. Hard requirements are checked before ranking.</p>
      </details>
      {eligible.length === 0 ? (
        <EmptyState icon={<ListChecks className="h-6 w-6" />} title="No suitable workshop yet" description="No workshop currently meets all hard requirements. Adjust your requirements or re-run matching later." />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {eligible.map((m) => {
            const c = m.score_components as unknown as ScoreComponents
            const planned = m.material_summary as unknown as PlannedMaterial[]
            return (
              <li key={m.id} className="rounded-2xl border border-leaf/15 bg-white/80 p-4 shadow-[0_8px_20px_-18px_rgba(53,61,37,0.65)]" data-testid="match">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-ink">{workshops[m.workshop_id]?.name ?? 'Workshop'}</p>
                    <RouteBadge route={m.route} />
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-bold text-forest">{Math.round(Number(m.score) * 100)}</p>
                    <p className="text-xs text-slate-500">suitability</p>
                  </div>
                </div>
                <div role="meter" aria-label={`Suitability ${Math.round(Number(m.score) * 100)} out of 100`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Number(m.score) * 100)} className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full rounded-full bg-leaf" style={{ width: `${Math.max(0, Math.min(100, Number(m.score) * 100))}%` }} />
                </div>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-700">
                  {m.reasons.slice(0, 2).map((r) => <li key={r}>{r}</li>)}
                </ul>
                {m.reasons.length > 2 && <details className="mt-2 text-xs"><summary className="cursor-pointer font-semibold text-forest">More suitability details</summary><ul className="mt-1 list-disc space-y-1 pl-5">{m.reasons.slice(2).map((reason) => <li key={reason}>{reason}</li>)}</ul></details>}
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
              <li key={m.id} className="rounded-xl border border-slate-200/70 bg-slate-50/80 p-3">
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
    <Card id="quotations" tabIndex={-1}>
      <h2 className="mb-1 flex items-center gap-2 text-lg"><Trophy className="h-5 w-5 text-action" aria-hidden /> Quotations</h2>
      <p className="mb-4 text-sm text-slate-600">Submitted prices and expected timing from Service Providers. Accepting a quotation reserves its materials and creates an order.</p>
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
  const totalMaterial = o.new_qty + o.recovered_qty
  const recoveredShare = totalMaterial > 0 ? (o.recovered_qty / totalMaterial) * 100 : 0
  return (
    <article className={`rounded-2xl border bg-white/80 p-4 shadow-[0_10px_26px_-22px_rgba(53,61,37,0.65)] ${recommended ? 'border-action/60 bg-orange/[0.035] ring-2 ring-mint' : 'border-slate-200/80'}`} data-testid="quotation">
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
          <p className="text-xl font-extrabold text-forest">{formatUGX(source.total_price_ugx)}</p>
          {r.score !== null && <p className="text-xs text-slate-500">rank score {Math.round(r.score * 100)}/100</p>}
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <div><dt className="text-slate-500">Expected completion</dt><dd className="font-bold">{formatDate(source.expected_completion_date)}</dd></div>
        <div><dt className="text-slate-500">District</dt><dd className="font-semibold">{workshop?.location_district ?? 'Location unavailable'}</dd></div>
        {o.savings_ugx !== null && o.savings_ugx > 0 && <div><dt className="text-slate-500">Potential saving vs comparable option</dt><dd className="font-semibold text-forest">{formatUGX(o.savings_ugx)}</dd></div>}
        {o.savings_ugx !== null && o.savings_ugx < 0 && <div><dt className="text-slate-500">Above comparable option</dt><dd className="font-semibold text-ink">{formatUGX(Math.abs(o.savings_ugx))}</dd></div>}
        {o.reduction_pct !== null && o.reduction_pct > 0 && <div><dt className="text-slate-500">Potential new-material reduction</dt><dd className="font-semibold text-forest">{formatPercent(o.reduction_pct)}</dd></div>}
        {o.reduction_pct !== null && o.reduction_pct < 0 && <div><dt className="text-slate-500">More new material than baseline</dt><dd className="font-semibold text-ink">{formatPercent(Math.abs(o.reduction_pct))}</dd></div>}
      </dl>
      {o.unit && totalMaterial > 0 ? (
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-xs font-semibold text-slate-600">
            <span>Material composition · {o.unit}</span>
            <span>{formatQuantity(o.recovered_qty, o.unit)} recovered</span>
          </div>
          <div role="img" aria-label={`${formatQuantity(o.recovered_qty, o.unit)} recovered and ${formatQuantity(o.new_qty, o.unit)} new material`} className="flex h-2.5 overflow-hidden rounded-full bg-slate-200">
            <span className="bg-leaf" style={{ width: `${recoveredShare}%` }} />
            <span className="bg-timber" style={{ width: `${100 - recoveredShare}%` }} />
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-slate-500"><span>Recovered</span><span>{formatQuantity(o.new_qty, o.unit)} new</span></div>
        </div>
      ) : <p className="mt-3 text-xs text-slate-500">Material composition not provided.</p>}
      {r.components.missing.length > 0 && <p className="mt-2 text-xs text-slate-500">Some suitability details are unavailable: {r.components.missing.join('; ')}.</p>}
      <details className="mt-3 border-t border-slate-200 pt-2 text-sm">
        <summary className="cursor-pointer font-semibold text-forest">Quotation details and assumptions</summary>
        <div className="mt-2 space-y-2 text-slate-600">
          <p><span className="font-semibold text-ink">Method:</span> {source.method}</p>
          {source.assumptions && <p><span className="font-semibold text-ink">Assumptions:</span> {source.assumptions}</p>}
          <p>Valid until {formatDate(source.valid_until)}.</p>
          {lines.length > 0 && (
            <ul className="list-disc pl-5 text-xs">
              {lines.map((line) => <li key={line.id}>{formatQuantity(Number(line.quantity), line.unit)} {line.condition} {line.material_type.replace(/_/g, ' ')}</li>)}
            </ul>
          )}
          <p className="text-xs">Estimated platform commission is {formatPercent(rate * 100)} ({formatUGX(o.commission_ugx)}); estimated Service Provider proceeds before costs are {formatUGX(o.artisan_proceeds_ugx)}. SkillWorks does not process payments.
            {o.reduction_pct === null && source.route !== 'repair' && ' No comparable new-material baseline was provided, so a reduction is not claimed.'}
          </p>
        </div>
      </details>
      {canAccept && source.status === 'submitted' && (
        <Button className="mt-3 w-full" onClick={() => onAccept(source.id)} loading={busy === `accept-${source.id}`} disabled={busy !== null || !r.eligible}>
          Accept this quotation
        </Button>
      )}
    </article>
  )
}
