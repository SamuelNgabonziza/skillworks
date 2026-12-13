import { Field, Input, Select, Textarea } from './ui.tsx'
import { categoryLabels, preferenceLabels } from './status.tsx'
import type { RequestRow } from '../types/app.ts'
import type { RequirementFields } from '../types/requirements.ts'
import { FURNITURE_SPECIALTIES, FURNITURE_SPECIALTY_LABELS } from '../../supabase/functions/_shared/catalog.ts'
import { parseFurnitureDimensionsCm } from '../../supabase/functions/_shared/matching.ts'
import { furnitureFeatureEnabled } from '../config/features.ts'

const availableCategories = Object.entries(categoryLabels).filter(([category]) => furnitureFeatureEnabled || category !== 'furniture')

export function pickRequirements(r: RequestRow): RequirementFields {
  const { request_type, product_category, product, quantity, dimensions, colour, intended_use, required_materials,
    material_preference, budget_ugx, budget_is_mandatory, deadline, special_requirements, location_district,
    existing_item_available, required_specialties } = r
  return { request_type, product_category, product, quantity, dimensions, colour, intended_use, required_materials,
    material_preference, budget_ugx, budget_is_mandatory, deadline, special_requirements, location_district,
    existing_item_available: existing_item_available ?? false, required_specialties: required_specialties ?? [] }
}

export function requirementProblems(v: RequirementFields): string[] {
  const problems: string[] = []
  if (!v.product_category) problems.push('Choose a product category')
  if (!v.quantity || v.quantity < 1) problems.push('Enter a quantity of at least 1')
  if (v.budget_is_mandatory && !v.budget_ugx) problems.push('Enter the budget or make it optional')
  if (!furnitureFeatureEnabled && v.product_category === 'furniture') problems.push('Furniture requests are not available in this release')
  if (furnitureFeatureEnabled && v.request_type === 'repair' && v.product_category === 'furniture' && !v.existing_item_available) problems.push('Confirm that the existing item is available for repair')
  if (furnitureFeatureEnabled && v.product_category === 'furniture' && !parseFurnitureDimensionsCm(v.dimensions))
    problems.push('Enter furniture length, width and height with explicit units')
  return problems
}

const text = (v: string) => (v.trim() === '' ? null : v)
const int = (v: string) => (v === '' ? null : Math.max(0, Math.round(Number(v))))

export function RequirementsForm({ value, onChange, disabled }: { value: RequirementFields; onChange: (v: RequirementFields) => void; disabled?: boolean }) {
  const set = <K extends keyof RequirementFields>(key: K, v: RequirementFields[K]) => onChange({ ...value, [key]: v })
  return (
    <fieldset disabled={disabled} className="grid gap-4 sm:grid-cols-2">
      <Field label="Request type" htmlFor="rq-type">
        <Select id="rq-type" value={value.request_type} onChange={(e) => set('request_type', e.target.value as RequirementFields['request_type'])}>
          <option value="production">Production (make new items)</option>
          <option value="repair">Repair (fix an existing item)</option>
        </Select>
      </Field>
      <Field label="Product category" htmlFor="rq-category">
        <Select id="rq-category" value={value.product_category ?? ''} onChange={(e) => set('product_category', (e.target.value || null) as RequirementFields['product_category'])}>
          <option value="">Select…</option>
          {!furnitureFeatureEnabled && value.product_category === 'furniture' && <option value="furniture" disabled>Furniture — not available yet</option>}
          {availableCategories.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </Select>
      </Field>
      <Field label="Product" htmlFor="rq-product">
        <Input id="rq-product" value={value.product ?? ''} onChange={(e) => set('product', text(e.target.value))} placeholder="e.g. Tote bag" />
      </Field>
      <Field label="Quantity" htmlFor="rq-quantity">
        <Input id="rq-quantity" type="number" min={1} value={value.quantity ?? ''} onChange={(e) => set('quantity', int(e.target.value))} />
      </Field>
      <details className="rounded-2xl border border-orange/15 bg-app/60 px-3 py-2 sm:col-span-2">
        <summary className="cursor-pointer py-1 text-sm font-extrabold text-forest">More details: dimensions, materials, budget and timing</summary>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
      <Field
        label="Dimensions"
        htmlFor="rq-dimensions"
        hint={furnitureFeatureEnabled && value.product_category === 'furniture' ? 'Use length × width × height with explicit units.' : undefined}
      >
        <Input id="rq-dimensions" value={value.dimensions ?? ''} onChange={(e) => set('dimensions', text(e.target.value))} placeholder={furnitureFeatureEnabled && value.product_category === 'furniture' ? 'e.g. 100 × 60 × 75 cm' : 'e.g. 40 × 35 cm'} />
      </Field>
      <Field label="Colour" htmlFor="rq-colour">
        <Input id="rq-colour" value={value.colour ?? ''} onChange={(e) => set('colour', text(e.target.value))} />
      </Field>
      <Field
        label="Required materials"
        htmlFor="rq-materials"
        hint={furnitureFeatureEnabled && value.product_category === 'furniture'
          ? 'List one primary type for matching; recovered and new stock of that type can be combined.'
          : 'Comma-separated, e.g. canvas, thread'}
      >
        <Input
          id="rq-materials"
          defaultValue={value.required_materials.join(', ')}
          onBlur={(e) => set('required_materials', e.target.value.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))}
        />
      </Field>
      <Field label="Material preference" htmlFor="rq-preference">
        <Select id="rq-preference" value={value.material_preference} onChange={(e) => set('material_preference', e.target.value as RequirementFields['material_preference'])}>
          {Object.entries(preferenceLabels).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </Select>
      </Field>
      <Field label="Budget (UGX)" htmlFor="rq-budget">
        <Input id="rq-budget" type="number" min={0} value={value.budget_ugx ?? ''} onChange={(e) => set('budget_ugx', int(e.target.value) || null)} />
      </Field>
      <Field label="Deadline" htmlFor="rq-deadline">
        <Input id="rq-deadline" type="date" value={value.deadline ?? ''} onChange={(e) => set('deadline', e.target.value || null)} />
      </Field>
      <label className="flex items-center gap-2 text-sm text-ink sm:col-span-2">
        <input type="checkbox" className="h-4 w-4 accent-[var(--color-action)]" checked={value.budget_is_mandatory} onChange={(e) => set('budget_is_mandatory', e.target.checked)} />
        The budget is a hard limit (quotations above it are excluded)
      </label>
      <Field label="Your district" htmlFor="rq-district" hint="Used only to compare with workshop districts">
        <Input id="rq-district" value={value.location_district ?? ''} onChange={(e) => set('location_district', text(e.target.value))} placeholder="e.g. Kampala" />
      </Field>
      <Field label="Intended use" htmlFor="rq-use">
        <Input id="rq-use" value={value.intended_use ?? ''} onChange={(e) => set('intended_use', text(e.target.value))} />
      </Field>
      {furnitureFeatureEnabled && value.product_category === 'furniture' && (
        <fieldset className="text-sm sm:col-span-2">
          <legend className="mb-1.5 font-bold text-forest">Furniture skills needed (optional)</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {FURNITURE_SPECIALTIES.map((skill) => (
              <label key={skill} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={value.required_specialties.includes(skill)}
                  onChange={(e) => set('required_specialties', e.target.checked
                    ? [...value.required_specialties, skill]
                    : value.required_specialties.filter((current) => current !== skill))}
                />
                {FURNITURE_SPECIALTY_LABELS[skill]}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {furnitureFeatureEnabled && value.request_type === 'repair' && value.product_category === 'furniture' && (
        <label className="flex items-start gap-2 text-sm text-ink sm:col-span-2">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--color-action)]" checked={value.existing_item_available} onChange={(e) => set('existing_item_available', e.target.checked)} />
          I have the item available for repair
        </label>
      )}
      <div className="sm:col-span-2">
        <Field label="Special requirements" htmlFor="rq-special">
          <Textarea id="rq-special" value={value.special_requirements ?? ''} onChange={(e) => set('special_requirements', text(e.target.value))} />
        </Field>
      </div>
        </div>
      </details>
    </fieldset>
  )
}
