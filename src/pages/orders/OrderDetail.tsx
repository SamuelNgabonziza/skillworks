import { useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Check, CheckCircle2, ClipboardCheck, Hammer, Play, Plus, Trash2, X } from 'lucide-react'
import { useAuth } from '../../services/auth.tsx'
import { supabase } from '../../services/supabase.ts'
import { check, checkMaybe, displayNames, errorMessage, useLoader } from '../../services/api.ts'
import { Alert, Badge, Button, Card, Field, Input, PageHeader, Select, Spinner } from '../../components/ui.tsx'
import { ConfirmDialog } from '../../components/ConfirmDialog.tsx'
import { OrderStatus, RouteBadge, orderLabels } from '../../components/status.tsx'
import { ImpactPanel } from '../../components/ImpactPanel.tsx'
import type { Database } from '../../types/database.types.ts'
import type { Material, MaterialUsage, Order, Quotation, QuotationMaterial } from '../../types/app.ts'
import { cx } from '../../components/ui.tsx'
import { formatDate, formatQuantity, formatUGX } from '../../utils/format.ts'
import { findOverReservedUsage, reservedQuantitiesByMaterial } from '../../domain/materialUsage.ts'

type Enums = Database['public']['Enums']
type Snapshot = { quotation: Quotation; materials: QuotationMaterial[] }
const STEPS: Enums['order_status'][] = ['pending_acceptance', 'accepted', 'in_progress', 'ready_for_confirmation', 'completed']

async function load(id: string, isArtisan: boolean) {
  const order = check(await supabase.from('orders').select('*').eq('id', id).single())
  const [request, workshop, events, usage, impact, names, materials] = await Promise.all([
    supabase.from('requests').select('id, title, quantity, product, request_type').eq('id', order.request_id).single().then(check),
    supabase.from('workshops').select('id, name, location_district').eq('id', order.workshop_id).single().then(check),
    supabase.from('order_events').select('*').eq('order_id', id).order('created_at').then(check),
    supabase.from('material_usage').select('*').eq('order_id', id).order('created_at').then(check),
    supabase.from('impact_records').select('*').eq('order_id', id).maybeSingle().then(checkMaybe),
    displayNames([order.customer_id]),
    isArtisan ? supabase.from('materials').select('*').eq('workshop_id', order.workshop_id).order('name').then(check) : Promise.resolve([] as Material[]),
  ])
  const actorNames = await displayNames(events.map((e) => e.actor_id ?? ''))
  return { order, request, workshop, events, usage, impact, customerName: names[order.customer_id] ?? 'Customer', actorNames, materials }
}

export default function OrderDetail() {
  const { id = '' } = useParams()
  const { profile } = useAuth()
  const isArtisan = profile?.role === 'artisan'
  const { data, error, loading, reload } = useLoader(() => load(id, isArtisan), [id, isArtisan])
  const [busy, setBusy] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [confirmation, setConfirmation] = useState<{ title: string; description: string; confirmLabel: string; action: () => Promise<void> } | null>(null)
  const actionInFlight = useRef(false)
  if (loading && !data) return <Spinner />
  if (error && !data) return <Alert kind="error" title="Order unavailable">{error}</Alert>
  if (!data) return null
  const { order } = data
  const snapshot = order.quotation_snapshot as unknown as Snapshot
  const q = snapshot.quotation

  async function act(label: string, fn: () => PromiseLike<{ error: { message: string } | null; data: unknown }>) {
    if (actionInFlight.current) return
    actionInFlight.current = true
    setBusy(label)
    setActionError(null)
    try {
      check(await fn())
      setNote('')
      await reload()
      setConfirmation(null)
    } catch (e) {
      setActionError(errorMessage(e))
    } finally {
      actionInFlight.current = false
      setBusy(null)
    }
  }
  function askToAct(
    label: string,
    title: string,
    description: string,
    confirmLabel: string,
    fn: () => PromiseLike<{ error: { message: string } | null; data: unknown }>,
  ) {
    setConfirmation({ title, description, confirmLabel, action: () => act(label, fn) })
  }
  const noteArg = note.trim() || undefined
  const materialFreeRepair = q.route === 'repair' && !snapshot.materials.some((m) => m.material_id)
  const usageMissing = !materialFreeRepair && data.usage.length === 0

  const artisanActions = isArtisan && (
    <>
      {order.status === 'pending_acceptance' && (
        <>
          <Button onClick={() => askToAct('accept', 'Accept this order?', 'Confirm that you can complete this work. The reserved materials will remain assigned to this order.', 'Accept order', () => supabase.rpc('respond_to_order', { p_order_id: id, p_accept: true, p_note: noteArg }))} disabled={busy !== null}><Check className="h-4 w-4" aria-hidden /> Accept order</Button>
          <Button variant="danger" onClick={() => askToAct('decline', 'Decline this order?', 'The order will be cancelled and reserved materials will be released.', 'Decline order', () => supabase.rpc('respond_to_order', { p_order_id: id, p_accept: false, p_note: noteArg }))} disabled={busy !== null}><X className="h-4 w-4" aria-hidden /> Decline</Button>
        </>
      )}
      {order.status === 'accepted' && <Button onClick={() => askToAct('start', 'Start this order?', 'This records that work has begun. Customer cancellation will no longer be available.', 'Start work', () => supabase.rpc('start_order', { p_order_id: id, p_note: noteArg }))} disabled={busy !== null}><Play className="h-4 w-4" aria-hidden /> Start work</Button>}
      {order.status === 'in_progress' && (
        <Button onClick={() => askToAct('ready', 'Mark this order ready?', 'The customer will be asked to review the finished work and confirm completion.', 'Mark ready', () => supabase.rpc('mark_order_ready', { p_order_id: id, p_note: noteArg }))} disabled={busy !== null || usageMissing} title={usageMissing ? 'Record the materials used first' : undefined}>
          <ClipboardCheck className="h-4 w-4" aria-hidden /> Mark ready for customer
        </Button>
      )}
    </>
  )
  const customerActions = !isArtisan && (
    <>
      {order.status === 'ready_for_confirmation' && (
        <Button onClick={() => askToAct('complete', 'Confirm order completion?', 'Confirm that you received the finished order. This records the final material and financial outcome.', 'Confirm completion', () => supabase.rpc('confirm_order_completion', { p_order_id: id }))} disabled={busy !== null}>
          <CheckCircle2 className="h-4 w-4" aria-hidden /> Confirm completion
        </Button>
      )}
      {(order.status === 'pending_acceptance' || order.status === 'accepted') && (
        <Button variant="danger" onClick={() => askToAct('cancel', 'Cancel this order?', 'The request will reopen so you can consider other quotations.', 'Cancel order', () => supabase.rpc('cancel_order', { p_order_id: id, p_note: noteArg }))} disabled={busy !== null}>
          <X className="h-4 w-4" aria-hidden /> Cancel order
        </Button>
      )}
    </>
  )
  const hasActions = (isArtisan && ['pending_acceptance', 'accepted', 'in_progress'].includes(order.status)) || (!isArtisan && ['pending_acceptance', 'accepted', 'ready_for_confirmation'].includes(order.status))

  return (
    <>
      <PageHeader
        title={data.request.title}
        description={isArtisan ? `Order from ${data.customerName}` : `Order with ${data.workshop.name}`}
        actions={<><RouteBadge route={q.route} /><OrderStatus status={order.status} /></>}
      />
      <div className="flex flex-col gap-5">
        {actionError && <Alert kind="error">{actionError}</Alert>}
        <Stepper status={order.status} />

        {isArtisan && order.status === 'in_progress' && <UsageForm orderId={id} snapshot={snapshot} materials={data.materials} usage={data.usage} onSaved={reload} />}

        {hasActions && (
          <Card className="border-orange/15 bg-gradient-to-br from-orange/[0.035] to-white">
            <h2 className="mb-3 text-lg">Next step</h2>
            <p className="mb-3 text-sm text-slate-600">{nextStepText(order, isArtisan, data.usage.length > 0, materialFreeRepair)}</p>
            {order.status !== 'ready_for_confirmation' && (
              <div className="mb-3 max-w-md"><Field label="Note (optional)" htmlFor="order-note"><Input id="order-note" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></Field></div>
            )}
            <div className="flex flex-wrap gap-2">{artisanActions}{customerActions}</div>
          </Card>
        )}

        {data.impact && <ImpactPanel impact={data.impact} />}

        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <h2 className="mb-3 text-lg">Agreed quotation</h2>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-slate-500">Price</dt><dd className="font-semibold">{formatUGX(order.total_price_ugx)}</dd></div>
              <div><dt className="text-slate-500">Ready by</dt><dd className="font-medium">{formatDate(q.expected_completion_date)}</dd></div>
              <div><dt className="text-slate-500">Workshop</dt><dd className="font-medium">{data.workshop.name}</dd></div>
              <div><dt className="text-slate-500">Customer</dt><dd className="font-medium">{data.customerName}</dd></div>
            </dl>
            <p className="mt-3 text-sm"><span className="font-medium">Method:</span> {q.method}</p>
            {snapshot.materials.length > 0 && (
              <>
                <p className="mt-3 text-sm font-medium">Planned materials {order.status !== 'completed' && order.status !== 'rejected' && order.status !== 'cancelled' && <span className="font-normal text-slate-500">(inventory items reserved)</span>}</p>
                <ul className="mt-1 text-sm text-slate-700">
                  {snapshot.materials.map((m) => <li key={m.id}>{formatQuantity(Number(m.quantity), m.unit)} {m.condition} {m.material_type.replace(/_/g, ' ')}</li>)}
                </ul>
              </>
            )}
          </Card>
          <Card>
            <h2 className="mb-3 text-lg">Recorded material use</h2>
            {data.usage.length === 0 ? (
              <p className="text-sm text-slate-500">The Service Provider records material use before marking the order ready.</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {data.usage.map((u) => (
                  <li key={u.id} className="flex justify-between py-2">
                    <span>{u.material_type.replace(/_/g, ' ')} <Badge tone={u.condition === 'recovered' ? 'green' : 'neutral'}>{u.condition}</Badge></span>
                    <span className="font-medium">{formatQuantity(Number(u.quantity_used), u.unit)} <span className="text-xs text-slate-500">({u.provenance})</span></span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card>
          <h2 className="mb-3 text-lg">History</h2>
          <ol className="space-y-2 text-sm">
            {data.events.map((e) => (
              <li key={e.id} className="flex flex-col gap-0.5 rounded-xl bg-slate-50/80 px-3 py-2 sm:flex-row sm:gap-3">
                <span className="w-44 shrink-0 text-slate-500">{new Date(e.created_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                <span><span className="font-medium">{orderLabels[e.to_status]}</span>{e.actor_id && data.actorNames[e.actor_id] && ` · ${data.actorNames[e.actor_id]}`}{e.note && ` · “${e.note}”`}</span>
              </li>
            ))}
          </ol>
        </Card>
        <Link to="/app/orders" className="text-sm font-semibold text-forest hover:underline">← All orders</Link>
      </div>
      <ConfirmDialog
        open={confirmation !== null}
        title={confirmation?.title ?? ''}
        description={confirmation?.description ?? ''}
        confirmLabel={confirmation?.confirmLabel ?? 'Confirm'}
        busy={busy !== null}
        onCancel={() => setConfirmation(null)}
        onConfirm={() => { if (confirmation) void confirmation.action().finally(() => setConfirmation(null)) }}
      />
    </>
  )
}

function nextStepText(order: Pick<Order, 'status'>, isArtisan: boolean, hasUsage: boolean, isRepair: boolean): string {
  switch (order.status) {
    case 'pending_acceptance':
      return isArtisan ? 'The customer accepted your quotation and the materials are reserved. Accept to commit, or decline to release them.' : 'Waiting for the Service Provider to accept. You can cancel until work starts.'
    case 'accepted':
      return isArtisan ? 'Start work when you begin production.' : 'The Service Provider has accepted. You can still cancel before work starts.'
    case 'in_progress':
      if (hasUsage) return 'Material use is recorded. Mark the order ready when the customer can collect it.'
      return isRepair ? 'Record any materials you used (a repair may need none), then mark the order ready.' : 'Record the materials you actually used, then mark the order ready.'
    case 'ready_for_confirmation':
      return 'Check the finished order. Confirming completion records the final material and financial outcome.'
    default:
      return ''
  }
}

function Stepper({ status }: { status: Enums['order_status'] }) {
  if (status === 'rejected' || status === 'cancelled')
    return <Alert kind="error" title={orderLabels[status]}>{status === 'rejected' ? 'The Service Provider declined this order; reserved materials were released and the request reopened.' : 'This order was cancelled; reserved materials were released.'}</Alert>
  const current = STEPS.indexOf(status)
  return (
    <ol className="grid grid-cols-5 gap-1 rounded-2xl border border-orange/10 bg-white/80 p-3 sm:p-4" aria-label="Order progress">
      {STEPS.map((s, i) => (
        <li key={s} className="flex min-w-0 flex-col items-center gap-1.5 text-center" aria-current={i === current ? 'step' : undefined}>
          <span className={cx('h-2 w-full rounded-full', i <= current ? 'bg-action' : 'bg-slate-200')} />
          <span className={cx('text-[10px] leading-tight sm:text-xs', i === current ? 'font-extrabold text-forest' : 'text-slate-600')}>{orderLabels[s]}</span>
        </li>
      ))}
    </ol>
  )
}

type UsageLine = { key: number; material_id: string; material_type: string; condition: Enums['material_condition']; unit: Enums['material_unit']; quantity: string }

function UsageForm({ orderId, snapshot, materials, usage, onSaved }: { orderId: string; snapshot: Snapshot; materials: Material[]; usage: MaterialUsage[]; onSaved: () => Promise<void> }) {
  // Start from the saved record when one exists, otherwise from the quoted (reserved) quantities.
  const recorded = usage.map((u) => ({ material_id: u.material_id ?? '', material_type: u.material_type, condition: u.condition, unit: u.unit, quantity: String(Number(u.quantity_used)) }))
  const [lines, setLines] = useState<UsageLine[]>(() =>
    (recorded.length > 0 ? recorded : snapshot.materials.map((m) => ({ material_id: m.material_id ?? '', material_type: m.material_type, condition: m.condition, unit: m.unit, quantity: String(Number(m.quantity)) })))
      .map((line, i) => ({ key: i, ...line })),
  )
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const submissionInFlight = useRef(false)
  const reserved = reservedQuantitiesByMaterial(snapshot.materials)
  const overReserved = findOverReservedUsage(lines, snapshot.materials)
  const reservedInventory = materials.filter((material) => reserved.has(material.id))
  const maxForLine = (line: UsageLine) => {
    if (!line.material_id) return undefined
    const total = reserved.get(line.material_id) ?? 0
    const otherUsage = lines
      .filter((other) => other.key !== line.key && other.material_id === line.material_id)
      .reduce((sum, other) => sum + (Number(other.quantity) > 0 ? Number(other.quantity) : 0), 0)
    return Math.max(0, total - otherUsage)
  }
  const update = (key: number, patch: Partial<UsageLine>) => setLines(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  const unchanged = recorded.length > 0 && lines.length === recorded.length && lines.every((line) => {
    const original = recorded[line.key]
    return original !== undefined
      && line.material_id === original.material_id
      && line.material_type === original.material_type
      && line.condition === original.condition
      && line.unit === original.unit
      && Number(line.quantity) === Number(original.quantity)
  })

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (submissionInFlight.current) return
    if (overReserved) {
      const material = materials.find((item) => item.id === overReserved.materialId)
      const materialName = material?.name ?? 'Reserved material'
      setErr(`${materialName}: ${formatQuantity(overReserved.used, material?.unit)} exceeds the ${formatQuantity(overReserved.reserved, material?.unit)} reserved for this order.`)
      return
    }
    submissionInFlight.current = true
    setBusy(true)
    setErr(null)
    try {
      const items = lines
        .filter((l) => Number(l.quantity) > 0)
        .map((l) => (l.material_id
          ? { material_id: l.material_id, quantity_used: Number(l.quantity) }
          : { material_type: l.material_type.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'), condition: l.condition, unit: l.unit, quantity_used: Number(l.quantity) }))
      check(await supabase.rpc('record_material_usage', { p_order_id: orderId, p_items: items }))
      await onSaved()
      setSaved(true)
    } catch (e2) {
      setErr(errorMessage(e2))
    } finally {
      submissionInFlight.current = false
      setBusy(false)
    }
  }

  const overReservedMaterial = overReserved && materials.find((material) => material.id === overReserved.materialId)
  if (saved) {
    return (
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-extrabold text-forest">Material use saved</h2><p className="text-sm text-slate-600">Your measured use is recorded for this order.</p></div>
          <Button type="button" variant="secondary" onClick={() => setSaved(false)}>Edit material use</Button>
        </div>
      </Card>
    )
  }
  return (
    <Card>
      <h2 className="mb-1 flex items-center gap-2 text-lg"><Hammer className="h-5 w-5 text-action" aria-hidden /> Record material use</h2>
      <p className="mb-4 text-sm text-slate-600">Enter measured use. Inventory entries cannot exceed this order's reserved quantities. Saving replaces the earlier record.</p>
      {reservedInventory.length > 0 && (
        <div className="mb-4 rounded-2xl border border-leaf/15 bg-mint/30 p-3">
          <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-slate-600">Reserved vs. entered</p>
          <ul className="space-y-1.5 text-sm">
            {reservedInventory.map((material) => {
              const used = lines.filter((line) => line.material_id === material.id).reduce((sum, line) => sum + (Number(line.quantity) > 0 ? Number(line.quantity) : 0), 0)
              return <li key={material.id} className="flex flex-wrap justify-between gap-x-3"><span className="font-semibold">{material.name}</span><span>{formatQuantity(used, material.unit)} entered / {formatQuantity(reserved.get(material.id), material.unit)} reserved</span></li>
            })}
          </ul>
        </div>
      )}
      <form onSubmit={submit} className="flex flex-col gap-3">
        {err && <Alert kind="error">{err}</Alert>}
        {overReserved && <Alert kind="error">{overReservedMaterial?.name ?? 'Reserved material'}: {formatQuantity(overReserved.used, overReservedMaterial?.unit)} exceeds the {formatQuantity(overReserved.reserved, overReservedMaterial?.unit)} reserved for this order.</Alert>}
        {lines.map((l, i) => (
          <div key={l.key} className="grid gap-2 rounded-2xl border border-slate-200/80 bg-white/70 p-3 sm:grid-cols-[1fr_8rem_auto] sm:items-end">
            <Field label={`Material ${i + 1}`} htmlFor={`u-mat-${l.key}`}>
              <Select id={`u-mat-${l.key}`} value={l.material_id} onChange={(e) => {
                const m = materials.find((x) => x.id === e.target.value)
                update(l.key, m ? { material_id: m.id, material_type: m.material_type, condition: m.condition, unit: m.unit } : { material_id: '' })
              }}>
                <option value="">Not from inventory</option>
                {reservedInventory.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.condition}) · reserved {formatQuantity(reserved.get(m.id), m.unit)}</option>)}
              </Select>
            </Field>
            <Field label={`Used (${l.unit})`} htmlFor={`u-qty-${l.key}`} hint={l.material_id ? `Reserved maximum: ${formatQuantity(maxForLine(l), l.unit)}` : 'Not linked to inventory stock.'}>
              <Input id={`u-qty-${l.key}`} type="number" min={0} step="0.001" max={maxForLine(l)} value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} />
            </Field>
            <Button type="button" variant="danger" onClick={() => setLines(lines.filter((x) => x.key !== l.key))} aria-label={`Remove material ${i + 1}`}><Trash2 className="h-4 w-4" aria-hidden /></Button>
            {!l.material_id && (
              <div className="grid grid-cols-3 gap-2 sm:col-span-3">
                <Input aria-label="Material type" value={l.material_type} onChange={(e) => update(l.key, { material_type: e.target.value })} placeholder="material type" />
                <Select aria-label="Condition" value={l.condition} onChange={(e) => update(l.key, { condition: e.target.value as Enums['material_condition'] })}><option value="new">new</option><option value="recovered">recovered</option></Select>
                <Select aria-label="Unit" value={l.unit} onChange={(e) => update(l.key, { unit: e.target.value as Enums['material_unit'] })}><option value="kg">kg</option><option value="m">m</option><option value="pieces">pieces</option></Select>
              </div>
            )}
          </div>
        ))}
        <div className="flex flex-wrap justify-between gap-2">
          <Button type="button" variant="ghost" onClick={() => setLines([...lines, { key: Date.now(), material_id: '', material_type: '', condition: 'new', unit: 'kg', quantity: '' }])}><Plus className="h-4 w-4" aria-hidden /> Add material</Button>
          <Button type="submit" loading={busy} disabled={Boolean(overReserved) || unchanged}>Save material use</Button>
        </div>
      </form>
    </Card>
  )
}
