import { useCallback, useRef, useState, type FormEvent } from 'react'
import { Boxes, Factory, Pencil, Plus, Store, Trash2 } from 'lucide-react'
import { useAuth } from '../../services/auth.tsx'
import { supabase } from '../../services/supabase.ts'
import { check, checkMaybe, errorMessage, refreshWorkshopMatches, useLoader } from '../../services/api.ts'
import { Alert, Badge, Button, Card, EmptyState, Field, Input, PageHeader, Select, Spinner, Textarea } from '../../components/ui.tsx'
import { ConfirmDialog } from '../../components/ConfirmDialog.tsx'
import { categoryLabels } from '../../components/status.tsx'
import { furnitureFeatureEnabled } from '../../config/features.ts'
import { FURNITURE_SPECIALTIES, FURNITURE_SPECIALTY_LABELS } from '../../../supabase/functions/_shared/catalog.ts'
import { isWoodMaterial } from '../../../supabase/functions/_shared/matching.ts'
import type { Capability, Material, Workshop } from '../../types/app.ts'
import type { Database } from '../../types/database.types.ts'
import { formatQuantity } from '../../utils/format.ts'

type Enums = Database['public']['Enums']
const CATEGORIES = (Object.keys(categoryLabels) as Enums['product_category'][]).filter((category) => furnitureFeatureEnabled || category !== 'furniture')
const UNITS: Enums['material_unit'][] = ['kg', 'm', 'pieces']

async function loadWorkshop(ownerId: string) {
  const workshop = checkMaybe(await supabase.from('workshops').select('*').eq('owner_id', ownerId).maybeSingle())
  if (!workshop) return { workshop: null, capabilities: [] as Capability[], materials: [] as Material[] }
  const [capabilities, materials] = await Promise.all([
    supabase.from('workshop_capabilities').select('*').eq('workshop_id', workshop.id).order('created_at').then(check),
    supabase.from('materials').select('*').eq('workshop_id', workshop.id).order('created_at').then(check),
  ])
  return { workshop, capabilities, materials }
}

export default function WorkshopPage() {
  const { profile } = useAuth()
  const { data, error, loading, reload } = useLoader(() => loadWorkshop(profile!.id), [profile?.id])
  const changed = useCallback(async () => {
    await reload()
    void refreshWorkshopMatches()
  }, [reload])
  if (loading && !data) return <Spinner />
  if (error && !data) return <Alert kind="error">{error}</Alert>
  if (!data) return null
  return (
    <>
      <PageHeader title="Workshop & materials" description="Your skills and stock determine matches. Inventory quantities stay private." />
      <div className="flex flex-col gap-5">
        <ProfileCard workshop={data.workshop} ownerId={profile!.id} onSaved={changed} />
        {data.workshop && (
          <>
            <CapabilitiesCard workshopId={data.workshop.id} capabilities={data.capabilities} onChanged={changed} />
            <MaterialsCard workshopId={data.workshop.id} materials={data.materials} onChanged={changed} />
          </>
        )}
      </div>
    </>
  )
}

function ProfileCard({ workshop, ownerId, onSaved }: { workshop: Workshop | null; ownerId: string; onSaved: () => Promise<void> }) {
  const [v, setV] = useState({
    name: workshop?.name ?? '',
    description: workshop?.description ?? '',
    location_district: workshop?.location_district ?? '',
    location_detail: workshop?.location_detail ?? '',
    offers_delivery: workshop?.offers_delivery ?? false,
    is_accepting_orders: workshop?.is_accepting_orders ?? true,
  })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)
  const submissionInFlight = useRef(false)
  const unchanged = Boolean(workshop)
    && v.name === workshop?.name
    && v.description === (workshop?.description ?? '')
    && v.location_district === (workshop?.location_district ?? '')
    && v.location_detail === (workshop?.location_detail ?? '')
    && v.offers_delivery === workshop?.offers_delivery
    && v.is_accepting_orders === workshop?.is_accepting_orders
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (submissionInFlight.current) return
    submissionInFlight.current = true
    setBusy(true)
    setMsg(null)
    const row = {
      name: v.name.trim(),
      description: v.description.trim() || null,
      location_district: v.location_district.trim() || null,
      location_detail: v.location_detail.trim() || null,
      offers_delivery: v.offers_delivery,
      is_accepting_orders: v.is_accepting_orders,
    }
    try {
      if (workshop) check(await supabase.from('workshops').update(row).eq('id', workshop.id))
      else check(await supabase.from('workshops').insert({ ...row, owner_id: ownerId }))
      await onSaved()
      setMsg({ kind: 'success', text: 'Workshop profile saved.' })
    } catch (err) {
      setMsg({ kind: 'error', text: errorMessage(err) })
    } finally {
      submissionInFlight.current = false
      setBusy(false)
    }
  }
  return (
    <Card>
      <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-ink"><Store className="h-5 w-5 text-action" aria-hidden /> Workshop profile</h2>
      {!workshop && <div className="mb-4"><Alert kind="info">Create your workshop profile to start receiving matched requests.</Alert></div>}
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {msg && <div className="sm:col-span-2"><Alert kind={msg.kind}>{msg.text}</Alert></div>}
        <Field label="Workshop name" htmlFor="ws-name"><Input id="ws-name" required minLength={2} maxLength={120} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
        <Field label="District" htmlFor="ws-district"><Input id="ws-district" maxLength={80} value={v.location_district} onChange={(e) => setV({ ...v, location_district: e.target.value })} placeholder="e.g. Kampala" /></Field>
        <Field label="Location detail" htmlFor="ws-detail"><Input id="ws-detail" maxLength={200} value={v.location_detail} onChange={(e) => setV({ ...v, location_detail: e.target.value })} placeholder="e.g. Owino Market, Block C" /></Field>
        <div className="flex flex-col justify-end gap-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4" checked={v.offers_delivery} onChange={(e) => setV({ ...v, offers_delivery: e.target.checked })} /> Offers delivery</label>
          <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4" checked={v.is_accepting_orders} onChange={(e) => setV({ ...v, is_accepting_orders: e.target.checked })} /> Accepting new orders</label>
        </div>
        <div className="sm:col-span-2"><Field label="Description" htmlFor="ws-desc"><Textarea id="ws-desc" maxLength={2000} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></Field></div>
        <div className="sm:col-span-2 flex justify-end"><Button type="submit" loading={busy} disabled={Boolean(workshop && unchanged)}>{workshop ? 'Save profile' : 'Create workshop'}</Button></div>
      </form>
    </Card>
  )
}

function CapabilitiesCard({ workshopId, capabilities, onChanged }: { workshopId: string; capabilities: Capability[]; onChanged: () => Promise<void> }) {
  const visibleCapabilities = capabilities.filter((capability) => furnitureFeatureEnabled || capability.product_category !== 'furniture')
  const blank = {
    product_category: 'bags' as Enums['product_category'],
    service: 'production' as Enums['service_type'],
    weekly_capacity_units: '',
    min_lead_time_days: '2',
    equipment: '',
    material_per_unit: '',
    material_unit: 'kg' as Enums['material_unit'],
    specialties: [] as string[],
    max_length_cm: '',
    max_width_cm: '',
    max_height_cm: '',
  }
  const [v, setV] = useState(blank)
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState<{ title: string; description: string; confirmLabel: string; action: () => Promise<void> } | null>(null)
  const submissionInFlight = useRef(false)
  async function add(e: FormEvent) {
    e.preventDefault()
    if (submissionInFlight.current) return
    submissionInFlight.current = true
    setBusy('add')
    setErr(null)
    try {
      const perUnit = v.material_per_unit === '' ? null : Number(v.material_per_unit)
      const dimensions = [v.max_length_cm, v.max_width_cm, v.max_height_cm].map((value) => value === '' ? null : Number(value))
      if (!furnitureFeatureEnabled && v.product_category === 'furniture')
        throw new Error('Furniture capabilities are not available in this release.')
      if (v.product_category === 'furniture' && dimensions.some((value) => value === null || !Number.isFinite(value) || value <= 0))
        throw new Error('Declare positive maximum length, width and height in centimetres for furniture.')
      const base = {
        workshop_id: workshopId,
        product_category: v.product_category,
        service: v.service,
        weekly_capacity_units: Number(v.weekly_capacity_units),
        min_lead_time_days: Number(v.min_lead_time_days || 0),
        equipment: v.equipment.trim() || null,
        material_per_unit: perUnit,
        material_unit: perUnit === null ? null : v.material_unit,
      }
      const row = furnitureFeatureEnabled ? {
        ...base,
        specialties: v.specialties,
        max_length_cm: v.product_category === 'furniture' ? dimensions[0] : null,
        max_width_cm: v.product_category === 'furniture' ? dimensions[1] : null,
        max_height_cm: v.product_category === 'furniture' ? dimensions[2] : null,
      } : base
      check(await supabase.from('workshop_capabilities').insert(row))
      setV(blank)
      await onChanged()
    } catch (e2) {
      setErr(errorMessage(e2).includes('duplicate') ? 'You already have this capability.' : errorMessage(e2))
    } finally {
      submissionInFlight.current = false
      setBusy(null)
    }
  }
  async function remove(id: string) {
    setBusy(id)
    try {
      check(await supabase.from('workshop_capabilities').delete().eq('id', id))
      await onChanged()
      setConfirmation(null)
    } catch (e2) {
      setErr(errorMessage(e2))
    } finally {
      setBusy(null)
    }
  }
  function askToRemove(capability: Capability) {
    setConfirmation({
      title: 'Remove this capability?',
      description: `${categoryLabels[capability.product_category]} · ${capability.service === 'repair' ? 'Repair' : 'Production'} will no longer be matched to new requests.`,
      confirmLabel: 'Remove capability',
      action: () => remove(capability.id),
    })
  }
  return (
    <>
    <Card>
      <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold text-ink"><Factory className="h-5 w-5 text-action" aria-hidden /> Capabilities & capacity</h2>
      <p className="mb-4 text-sm text-slate-600">Declare material use per unit so matching can check stock.{furnitureFeatureEnabled && ' Furniture also needs maximum dimensions.'}</p>
      {err && <div className="mb-3"><Alert kind="error">{err}</Alert></div>}
      {visibleCapabilities.length === 0 ? (
        <p className="mb-4 text-sm text-slate-500">No capabilities yet.</p>
      ) : (
        <ul className="mb-4 divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white/70">
          {visibleCapabilities.map((c) => (
            <li key={c.id} className="flex flex-col gap-2 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium text-ink">{categoryLabels[c.product_category]} · {c.service === 'repair' ? 'Repair' : 'Production'}</p>
                <p className="text-slate-600">
                  {c.weekly_capacity_units} units/week · lead time {c.min_lead_time_days} days
                  {c.material_per_unit !== null && ` · ${formatQuantity(Number(c.material_per_unit), c.material_unit)} per unit`}
                  {furnitureFeatureEnabled && c.product_category === 'furniture' && c.max_length_cm != null && ` · max ${c.max_length_cm} × ${c.max_width_cm} × ${c.max_height_cm} cm`}
                  {furnitureFeatureEnabled && (c.specialties ?? []).length > 0 && ` · ${(c.specialties ?? []).map((skill) => FURNITURE_SPECIALTY_LABELS[skill as keyof typeof FURNITURE_SPECIALTY_LABELS] ?? skill).join(', ')}`}
                  {c.equipment && ` · ${c.equipment}`}
                </p>
              </div>
              <Button variant="danger" onClick={() => askToRemove(c)} disabled={busy !== null} aria-label={`Remove ${c.product_category} ${c.service}`}><Trash2 className="h-4 w-4" aria-hidden /></Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="grid gap-3 rounded-2xl border border-orange/10 bg-app/60 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Category" htmlFor="cap-cat"><Select id="cap-cat" value={v.product_category} onChange={(e) => setV({ ...v, product_category: e.target.value as Enums['product_category'] })}>{CATEGORIES.map((c) => <option key={c} value={c}>{categoryLabels[c]}</option>)}</Select></Field>
        <Field label="Service" htmlFor="cap-svc"><Select id="cap-svc" value={v.service} onChange={(e) => setV({ ...v, service: e.target.value as Enums['service_type'] })}><option value="production">Production</option><option value="repair">Repair</option></Select></Field>
        <Field label="Capacity (units/week)" htmlFor="cap-capacity"><Input id="cap-capacity" type="number" min={1} required value={v.weekly_capacity_units} onChange={(e) => setV({ ...v, weekly_capacity_units: e.target.value })} /></Field>
        <Field label="Minimum lead time (days)" htmlFor="cap-lead"><Input id="cap-lead" type="number" min={0} max={365} required value={v.min_lead_time_days} onChange={(e) => setV({ ...v, min_lead_time_days: e.target.value })} /></Field>
        <Field label="Material per unit" htmlFor="cap-per-unit" hint="e.g. 0.2 kg of fabric per bag"><Input id="cap-per-unit" type="number" min={0.0001} step="any" value={v.material_per_unit} onChange={(e) => setV({ ...v, material_per_unit: e.target.value })} /></Field>
        <Field label="Unit" htmlFor="cap-unit"><Select id="cap-unit" value={v.material_unit} onChange={(e) => setV({ ...v, material_unit: e.target.value as Enums['material_unit'] })}>{UNITS.map((u) => <option key={u} value={u}>{u}</option>)}</Select></Field>
        <div className="sm:col-span-2"><Field label="Equipment" htmlFor="cap-eq"><Input id="cap-eq" maxLength={500} value={v.equipment} onChange={(e) => setV({ ...v, equipment: e.target.value })} placeholder="e.g. 2 industrial sewing machines, screen printer" /></Field></div>
        {furnitureFeatureEnabled && v.product_category === 'furniture' && (
          <>
            <fieldset className="sm:col-span-2 text-sm">
              <legend className="mb-1.5 font-medium text-ink">Furniture skills offered</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {FURNITURE_SPECIALTIES.map((skill) => (
                  <label key={skill} className="flex items-center gap-1">
                    <input type="checkbox" checked={v.specialties.includes(skill)} onChange={(e) => setV({ ...v, specialties: e.target.checked ? [...v.specialties, skill] : v.specialties.filter((item) => item !== skill) })} />
                    {FURNITURE_SPECIALTY_LABELS[skill]}
                  </label>
                ))}
              </div>
            </fieldset>
            <Field label="Maximum length (cm)" htmlFor="cap-max-length"><Input id="cap-max-length" type="number" min={0.01} step="any" required value={v.max_length_cm} onChange={(e) => setV({ ...v, max_length_cm: e.target.value })} /></Field>
            <Field label="Maximum width (cm)" htmlFor="cap-max-width"><Input id="cap-max-width" type="number" min={0.01} step="any" required value={v.max_width_cm} onChange={(e) => setV({ ...v, max_width_cm: e.target.value })} /></Field>
            <Field label="Maximum height (cm)" htmlFor="cap-max-height"><Input id="cap-max-height" type="number" min={0.01} step="any" required value={v.max_height_cm} onChange={(e) => setV({ ...v, max_height_cm: e.target.value })} /></Field>
          </>
        )}
        <div className="sm:col-span-2 lg:col-span-4 flex justify-end"><Button type="submit" loading={busy === 'add'}><Plus className="h-4 w-4" aria-hidden /> Add capability</Button></div>
      </form>
    </Card>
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

const blankMaterial = { name: '', material_type: '', condition: 'recovered' as Enums['material_condition'], unit: 'kg' as Enums['material_unit'], quantity_available: '', quality_grade: 'A' as Enums['quality_grade'], colour: '', suitable_for: ['bags'] as Enums['product_category'][], structural_suitable: false, notes: '' }

function MaterialsCard({ workshopId, materials, onChanged }: { workshopId: string; materials: Material[]; onChanged: () => Promise<void> }) {
  const [editing, setEditing] = useState<string | null>(null)
  const [v, setV] = useState(blankMaterial)
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState<{ title: string; description: string; confirmLabel: string; action: () => Promise<void> } | null>(null)
  const submissionInFlight = useRef(false)
  const original = materials.find((material) => material.id === editing)
  const unchanged = Boolean(original)
    && v.name === original?.name
    && v.material_type === original?.material_type
    && v.condition === original?.condition
    && v.unit === original?.unit
    && Number(v.quantity_available) === Number(original?.quantity_available)
    && v.quality_grade === original?.quality_grade
    && v.colour === (original?.colour ?? '')
    && JSON.stringify(v.suitable_for) === JSON.stringify(original?.suitable_for)
    && v.structural_suitable === (original?.structural_suitable ?? false)
    && v.notes === (original?.notes ?? '')

  function edit(m: Material) {
    setEditing(m.id)
      setV({ name: m.name, material_type: m.material_type, condition: m.condition, unit: m.unit, quantity_available: String(m.quantity_available), quality_grade: m.quality_grade, colour: m.colour ?? '', suitable_for: m.suitable_for, structural_suitable: m.structural_suitable ?? false, notes: m.notes ?? '' })
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (submissionInFlight.current) return
    submissionInFlight.current = true
    setBusy('save')
    setErr(null)
    const type = v.material_type.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
    const row = {
      name: v.name.trim(),
      material_type: type,
      condition: v.condition,
      unit: v.unit,
      quantity_available: Number(v.quantity_available),
      quality_grade: v.quality_grade,
      colour: v.colour.trim() || null,
      suitable_for: v.suitable_for,
      ...(furnitureFeatureEnabled ? {
        structural_suitable: v.structural_suitable && v.condition === 'recovered' && v.suitable_for.includes('furniture') && isWoodMaterial({ material_type: type, name: v.name }),
      } : {}),
      notes: v.notes.trim() || null,
    }
    try {
      if (!/^[a-z][a-z0-9_]{1,40}$/.test(type)) throw new Error('Material type must start with a letter, e.g. cotton_canvas')
      if (editing) check(await supabase.from('materials').update(row).eq('id', editing))
      else check(await supabase.from('materials').insert({ ...row, workshop_id: workshopId }))
      setEditing(null)
      setV(blankMaterial)
      await onChanged()
    } catch (e2) {
      const m = errorMessage(e2)
      setErr(m.includes('materials_reserved_le_available') ? 'Quantity cannot be lower than the amount reserved for orders.' : m)
    } finally {
      submissionInFlight.current = false
      setBusy(null)
    }
  }

  async function remove(m: Material) {
    setBusy(m.id)
    try {
      check(await supabase.from('materials').delete().eq('id', m.id))
      await onChanged()
      setConfirmation(null)
    } catch (e2) {
      setErr(errorMessage(e2))
    } finally {
      setBusy(null)
    }
  }

  function askToRemove(m: Material) {
    setConfirmation({
      title: 'Remove this material?',
      description: `${m.name} will be removed from your workshop inventory.`,
      confirmLabel: 'Remove material',
      action: () => remove(m),
    })
  }

  return (
    <>
    <Card>
      <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold text-ink"><Boxes className="h-5 w-5 text-action" aria-hidden /> Material inventory</h2>
      <p className="mb-4 text-sm text-slate-600">Recovered materials are stock you already hold; reserved quantities belong to accepted orders.{furnitureFeatureEnabled && ' Confirm recovered wood is structurally suitable before listing it for furniture.'}</p>
      {err && <div className="mb-3"><Alert kind="error">{err}</Alert></div>}
      {materials.length === 0 ? (
        <EmptyState icon={<Boxes className="h-6 w-6" />} title="No materials yet" description="Add the materials you hold so the matching engine can verify stock." />
      ) : (
        <div className="mb-4 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/80">
          <table className="min-w-full text-sm">
            <thead className="bg-app text-left text-slate-700">
              <tr><th className="p-2">Material</th><th className="p-2">Condition</th><th className="p-2">Grade</th><th className="p-2 text-right">Available</th><th className="p-2 text-right">Reserved</th><th className="p-2">Suitable for</th><th className="p-2" /></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {materials.map((m) => (
                <tr key={m.id} className="transition-colors hover:bg-mint/20">
                  <td className="p-2"><p className="font-medium text-ink">{m.name}</p><p className="text-xs text-slate-500">{m.material_type}{m.colour && ` · ${m.colour}`}</p></td>
                  <td className="p-2"><Badge tone={m.condition === 'recovered' ? 'green' : 'neutral'}>{m.condition}</Badge></td>
                  <td className="p-2">{m.quality_grade}</td>
                  <td className="p-2 text-right">{formatQuantity(Number(m.quantity_available), m.unit)}</td>
                  <td className="p-2 text-right">{formatQuantity(Number(m.quantity_reserved), m.unit)}</td>
                  <td className="p-2 text-xs">{m.suitable_for.filter((c) => furnitureFeatureEnabled || c !== 'furniture').map((c) => categoryLabels[c]).join(', ') || 'No enabled categories'}{furnitureFeatureEnabled && m.structural_suitable && <p className="text-green-700">Structural suitability confirmed</p>}</td>
                  <td className="p-2">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" onClick={() => edit(m)} aria-label={`Edit ${m.name}`}><Pencil className="h-4 w-4" aria-hidden /></Button>
                      <Button variant="danger" onClick={() => askToRemove(m)} disabled={busy !== null || Number(m.quantity_reserved) > 0} aria-label={`Remove ${m.name}`}><Trash2 className="h-4 w-4" aria-hidden /></Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <form onSubmit={save} className="grid gap-3 rounded-2xl border border-orange/10 bg-app/60 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <p className="font-extrabold text-forest sm:col-span-2 lg:col-span-4">{editing ? 'Edit material' : 'Add material'}</p>
        <Field label="Name" htmlFor="mat-name"><Input id="mat-name" required minLength={2} maxLength={120} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="e.g. Canvas offcuts" /></Field>
        <Field label="Material type" htmlFor="mat-type" hint="Use the same type for new/recovered equivalents, e.g. timber"><Input id="mat-type" required value={v.material_type} onChange={(e) => setV({ ...v, material_type: e.target.value })} /></Field>
        <Field label="Condition" htmlFor="mat-cond"><Select id="mat-cond" value={v.condition} onChange={(e) => setV({ ...v, condition: e.target.value as Enums['material_condition'] })}><option value="recovered">Recovered</option><option value="new">New</option></Select></Field>
        <Field label="Quality grade" htmlFor="mat-grade" hint="Grade C is not matched for production"><Select id="mat-grade" value={v.quality_grade} onChange={(e) => setV({ ...v, quality_grade: e.target.value as Enums['quality_grade'] })}><option value="A">A</option><option value="B">B</option><option value="C">C</option></Select></Field>
        <Field label="Quantity available" htmlFor="mat-qty"><Input id="mat-qty" type="number" min={0} step="any" required value={v.quantity_available} onChange={(e) => setV({ ...v, quantity_available: e.target.value })} /></Field>
        <Field label="Unit" htmlFor="mat-unit"><Select id="mat-unit" value={v.unit} onChange={(e) => setV({ ...v, unit: e.target.value as Enums['material_unit'] })}>{UNITS.map((u) => <option key={u} value={u}>{u}</option>)}</Select></Field>
        <Field label="Colour" htmlFor="mat-colour"><Input id="mat-colour" maxLength={60} value={v.colour} onChange={(e) => setV({ ...v, colour: e.target.value })} /></Field>
        <fieldset className="text-sm">
          <legend className="mb-1.5 font-medium text-ink">Suitable for</legend>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {CATEGORIES.map((c) => (
              <label key={c} className="flex items-center gap-1">
                <input type="checkbox" checked={v.suitable_for.includes(c)} onChange={(e) => setV({ ...v, suitable_for: e.target.checked ? [...v.suitable_for, c] : v.suitable_for.filter((x) => x !== c) })} />
                {categoryLabels[c]}
              </label>
            ))}
          </div>
        </fieldset>
        {furnitureFeatureEnabled && v.condition === 'recovered' && v.suitable_for.includes('furniture') && isWoodMaterial({ material_type: v.material_type, name: v.name }) && (
          <label className="flex items-start gap-2 text-sm text-ink sm:col-span-2 lg:col-span-4">
            <input type="checkbox" className="mt-0.5 h-4 w-4" checked={v.structural_suitable} onChange={(e) => setV({ ...v, structural_suitable: e.target.checked })} />
            I have checked this recovered wood and confirm it is structurally suitable for the furniture use listed
          </label>
        )}
        <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2">
          {editing && <Button type="button" variant="secondary" onClick={() => { setEditing(null); setV(blankMaterial) }}>Cancel</Button>}
          <Button type="submit" loading={busy === 'save'} disabled={Boolean(editing && unchanged)}>{editing ? 'Save material' : <><Plus className="h-4 w-4" aria-hidden /> Add material</>}</Button>
        </div>
      </form>
    </Card>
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
