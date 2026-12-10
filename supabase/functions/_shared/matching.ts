// Deterministic circular matching engine (pure TypeScript, no I/O).
// Shared by the `match-request` Edge Function and the unit tests.
//
// 1. Hard constraints are applied first; any failure excludes the (workshop, route) option:
//    accepting orders, capability for the product category and service, compatible materials
//    (type, product suitability, grade A/B, same unit as the declared use), sufficient unreserved
//    inventory, and capacity to finish before the deadline. Mandatory budgets are enforced
//    against quotation prices, because no price exists before an artisan quotes.
// 2. Eligible options are ranked with
//      score = 0.35 cost + 0.35 conservation + 0.20 delivery + 0.10 location
//    Each component is normalised to [0, 1]. A component whose input is missing scores a
//    neutral 0.5 and is listed in `missing`; distances are never invented.
import type { ProductCategory } from './catalog.ts'

export const ENGINE_VERSION = 'match-v1'
export const WEIGHTS = { cost: 0.35, conservation: 0.35, delivery: 0.2, location: 0.1 } as const
export const NEUTRAL = 0.5

export type Route = 'repair' | 'recovered_production' | 'new_production'
export type Unit = 'kg' | 'm' | 'pieces'
export type Grade = 'A' | 'B' | 'C'
export type Preference = 'prefer_recovered' | 'recovered_only' | 'new_only' | 'no_preference'

export interface MatchRequest {
  request_type: 'production' | 'repair'
  product_category: ProductCategory | null
  quantity: number | null
  dimensions: string | null
  required_materials: string[]
  required_specialties: string[]
  existing_item_available: boolean
  material_preference: Preference
  deadline: string | null
  location_district: string | null
}

export interface MatchMaterial {
  id: string
  name: string
  material_type: string
  condition: 'new' | 'recovered'
  unit: Unit
  quantity_available: number
  quantity_reserved: number
  quality_grade: Grade
  suitable_for: string[]
  structural_suitable: boolean
}

export interface MatchCapability {
  product_category: string
  service: 'production' | 'repair'
  weekly_capacity_units: number
  min_lead_time_days: number
  material_per_unit: number | null
  material_unit: Unit | null
  specialties: string[]
  max_length_cm: number | null
  max_width_cm: number | null
  max_height_cm: number | null
}

export interface MatchWorkshop {
  id: string
  name: string
  location_district: string | null
  offers_delivery: boolean
  is_accepting_orders: boolean
  capabilities: MatchCapability[]
  materials: MatchMaterial[]
}

export interface PlannedMaterial {
  material_id: string
  name: string
  material_type: string
  condition: 'new' | 'recovered'
  quality_grade: Grade
  unit: Unit
  planned_qty: number
}

export interface ScoreComponents {
  cost: number
  conservation: number
  delivery: number
  location: number
  missing: string[]
  estimated_days: number | null
  needed_qty: number | null
  unit: Unit | null
}

export interface MatchResult {
  workshop_id: string
  workshop_name: string
  route: Route
  eligible: boolean
  score: number | null
  score_components: ScoreComponents
  material_summary: PlannedMaterial[]
  reasons: string[]
  exclusion_reasons: string[]
}

const STOP_WORDS = new Set(['fabric', 'fabrics', 'material', 'materials', 'new', 'recovered', 'reused', 'reusable', 'recycled', 'the', 'and', 'for', 'with', 'any'])

export const round = (value: number, places = 3) => Math.round(value * 10 ** places) / 10 ** places
const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t))
}

/** A material is type-compatible when no specific type was requested or any requested token appears in its type or name. */
export function materialTypeMatches(required: string[], material: Pick<MatchMaterial, 'material_type' | 'name'>): boolean {
  const wanted = required.flatMap(tokens)
  if (wanted.length === 0) return true
  const have = new Set(tokens(`${material.material_type} ${material.name}`))
  return wanted.some((t) => have.has(t))
}

export function isWoodMaterial(material: Pick<MatchMaterial, 'material_type' | 'name'>): boolean {
  return /(?:^|[^a-z])(wood|wooden|timber|lumber|board|plywood)(?:$|[^a-z])/i.test(
    `${material.material_type} ${material.name}`.replace(/[^a-z]+/gi, ' '),
  )
}

function toCentimetres(value: number, unit: string): number {
  if (unit === 'mm') return value / 10
  if (unit === 'm') return value * 100
  if (unit === 'in' || unit === 'inch' || unit === 'inches') return value * 2.54
  return value
}

/** Parses an explicit length × width × height triplet; unitless dimensions are not assumed. */
export function parseFurnitureDimensionsCm(value: string | null): [number, number, number] | null {
  if (!value) return null
  const dimension = String.raw`(\d+(?:\.\d+)?)\s*(mm|cm|m|in(?:ch(?:es)?)?)?`
  const match = new RegExp(`^\\s*${dimension}\\s*[x×]\\s*${dimension}\\s*[x×]\\s*${dimension}\\s*$`, 'i').exec(value)
  if (!match) return null
  const entries = [
    { value: Number(match[1]), unit: match[2]?.toLowerCase() ?? null },
    { value: Number(match[3]), unit: match[4]?.toLowerCase() ?? null },
    { value: Number(match[5]), unit: match[6]?.toLowerCase() ?? null },
  ]
  const trailingUnit = entries[2].unit
  if (trailingUnit && entries.slice(0, 2).every((entry) => !entry.unit)) {
    entries.forEach((entry) => { entry.unit = trailingUnit })
  }
  if (entries.some((entry) => !entry.unit)) return null
  const dimensions = entries.map((entry) => toCentimetres(entry.value, entry.unit!))
  return dimensions.every((n) => Number.isFinite(n) && n > 0) ? dimensions as [number, number, number] : null
}

function furnitureMaterialFamily(value: string): string {
  const normalized = value.toLowerCase().replace(/[^a-z0-9]+/g, ' ')
  if (/\b(wood|wooden|timber|lumber|board|plywood)\b/.test(normalized)) return 'wood'
  if (/\b(upholstery|fabric|textile|cloth)\b/.test(normalized)) return 'textile'
  if (/\b(metal|steel|iron|aluminium|aluminum)\b/.test(normalized)) return 'metal'
  if (/\b(glass)\b/.test(normalized)) return 'glass'
  return tokens(normalized).join(' ')
}

function hasUnallocatedFurnitureMaterialTypes(required: string[]): boolean {
  return new Set(required.map(furnitureMaterialFamily).filter(Boolean)).size > 1
}

export function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.UTC(+fromIso.slice(0, 4), +fromIso.slice(5, 7) - 1, +fromIso.slice(8, 10))
  const to = Date.UTC(+toIso.slice(0, 4), +toIso.slice(5, 7) - 1, +toIso.slice(8, 10))
  return Math.round((to - from) / 86_400_000)
}

export function estimateDays(cap: Pick<MatchCapability, 'weekly_capacity_units' | 'min_lead_time_days'>, quantity: number): number {
  return cap.min_lead_time_days + Math.ceil((quantity / cap.weekly_capacity_units) * 7)
}

/** Delivery suitability: 0.5 + 0.5 x share of the time before the deadline left unused. */
export function deliveryScore(estimatedDays: number | null, daysToDeadline: number | null): number | null {
  if (estimatedDays === null || daysToDeadline === null) return null
  if (daysToDeadline <= 0) return estimatedDays <= 0 ? NEUTRAL : 0
  return round(NEUTRAL + NEUTRAL * clamp01((daysToDeadline - estimatedDays) / daysToDeadline), 4)
}

/** Location suitability from districts only: same 1, different with delivery 0.6, different 0.3, unknown null. */
export function locationScore(customer: string | null, workshop: string | null, offersDelivery: boolean): number | null {
  if (!customer?.trim() || !workshop?.trim()) return null
  if (customer.trim().toLowerCase() === workshop.trim().toLowerCase()) return 1
  return offersDelivery ? 0.6 : 0.3
}

export function weightedScore(c: Pick<ScoreComponents, 'cost' | 'conservation' | 'delivery' | 'location'>): number {
  return round(WEIGHTS.cost * c.cost + WEIGHTS.conservation * c.conservation + WEIGHTS.delivery * c.delivery + WEIGHTS.location * c.location, 4)
}

function routesFor(req: MatchRequest): Route[] {
  if (req.request_type === 'repair') return ['repair']
  if (req.material_preference === 'new_only') return ['new_production']
  if (req.material_preference === 'recovered_only') return ['recovered_production']
  return ['recovered_production', 'new_production']
}

function take(pool: MatchMaterial[], needed: number): PlannedMaterial[] {
  const planned: PlannedMaterial[] = []
  let remaining = needed
  for (const m of pool) {
    if (remaining <= 0) break
    const free = round(m.quantity_available - m.quantity_reserved)
    const qty = round(Math.min(free, remaining))
    if (qty <= 0) continue
    planned.push({ material_id: m.id, name: m.name, material_type: m.material_type, condition: m.condition, quality_grade: m.quality_grade, unit: m.unit, planned_qty: qty })
    remaining = round(remaining - qty)
  }
  return planned
}

const sumQty = (items: PlannedMaterial[]) => round(items.reduce((s, i) => s + i.planned_qty, 0))
const fmt = (n: number) => String(round(n))

export function matchRequest(req: MatchRequest, workshops: MatchWorkshop[], todayIso: string): MatchResult[] {
  const service = req.request_type
  const quantity = req.quantity ?? 0
  const daysToDeadline = req.deadline ? daysBetween(todayIso, req.deadline) : null
  const results: MatchResult[] = []

  for (const w of workshops) {
    const cap = w.capabilities.find((c) => c.product_category === req.product_category && c.service === service) ?? null
    const common: string[] = []
    if (!w.is_accepting_orders) common.push('Workshop is not accepting orders')
    if (!req.product_category || !req.quantity) common.push('Request is missing a product category or quantity')
    if (!cap) common.push(`No ${service} capability for ${req.product_category ?? 'this product'}`)
    if (service === 'repair' && req.product_category === 'furniture' && !req.existing_item_available)
      common.push('Confirm an existing item is available before matching a repair')
    if (req.product_category === 'furniture') {
      const requestedDimensions = parseFurnitureDimensionsCm(req.dimensions)
      if (!requestedDimensions) {
        common.push('Provide length, width and height with explicit units before matching furniture')
      } else if (cap) {
        const limits = [cap.max_length_cm, cap.max_width_cm, cap.max_height_cm]
        if (limits.some((limit) => limit === null || !Number.isFinite(limit) || limit <= 0)) {
          common.push('Workshop has not declared maximum furniture dimensions')
        } else if (requestedDimensions.some((dimension, index) => dimension > Number(limits[index]))) {
          common.push('Furniture dimensions exceed this workshop capability')
        }
      }
      if (cap && req.required_specialties.some((skill) => !cap.specialties.includes(skill)))
        common.push('Workshop has not confirmed all required furniture skills')
      if (req.request_type === 'production' && hasUnallocatedFurnitureMaterialTypes(req.required_materials))
        common.push('Material quantities for different furniture material types are not declared separately')
    }
    const estimatedDays = cap && quantity > 0 ? estimateDays(cap, quantity) : null
    if (estimatedDays !== null && daysToDeadline !== null && estimatedDays > daysToDeadline)
      common.push(`Needs about ${estimatedDays} days but the deadline is in ${daysToDeadline} days`)

    const location = locationScore(req.location_district, w.location_district, w.offers_delivery)
    const delivery = deliveryScore(estimatedDays, daysToDeadline)

    for (const route of routesFor(req)) {
      const exclusions = [...common]
      const reasons: string[] = []
      let planned: PlannedMaterial[] = []
      let conservation = route === 'repair' ? 1 : 0
      let needed: number | null = null
      const unit = cap?.material_unit ?? null

      if (route !== 'repair' && cap) {
        if (cap.material_per_unit === null || unit === null) {
          exclusions.push('Workshop has not declared material use per unit, so inventory cannot be verified')
        } else {
          needed = round(quantity * cap.material_per_unit)
          const compatible = w.materials
            .filter((m) => m.unit === unit && m.suitable_for.includes(req.product_category ?? '') && m.quality_grade !== 'C')
            .filter((m) => m.quantity_available - m.quantity_reserved > 0 && materialTypeMatches(req.required_materials, m))
            .filter((m) => req.product_category !== 'furniture' || m.condition !== 'recovered' || !isWoodMaterial(m) || m.structural_suitable)
            .sort((a, b) => a.quality_grade.localeCompare(b.quality_grade) || b.quantity_available - b.quantity_reserved - (a.quantity_available - a.quantity_reserved) || a.id.localeCompare(b.id))
          const recoveredPool = compatible.filter((m) => m.condition === 'recovered')
          const newPool = compatible.filter((m) => m.condition === 'new')
          if (route === 'recovered_production') {
            const recovered = take(recoveredPool, needed)
            if (recovered.length === 0) exclusions.push('No compatible recovered material in stock')
            const topUp = req.material_preference === 'recovered_only' ? [] : take(newPool, round(needed - sumQty(recovered)))
            planned = [...recovered, ...topUp]
          } else {
            planned = take(newPool, needed)
          }
          const covered = sumQty(planned)
          // Inventory is private to the workshop: say stock is short without disclosing how much it holds.
          if (covered < needed)
            exclusions.push(`Not enough unreserved compatible material for the ${fmt(needed)} ${unit} needed`)
          const recoveredQty = sumQty(planned.filter((p) => p.condition === 'recovered'))
          conservation = needed > 0 ? round(Math.min(recoveredQty, needed) / needed, 4) : 0
        }
      }

      const missing = ['cost: no price until the artisan quotes']
      if (delivery === null) missing.push('delivery: no deadline given')
      if (location === null) missing.push('location: district not provided')
      const components: ScoreComponents = {
        cost: NEUTRAL,
        conservation,
        delivery: delivery ?? NEUTRAL,
        location: location ?? NEUTRAL,
        missing,
        estimated_days: estimatedDays,
        needed_qty: needed,
        unit: route === 'repair' ? null : unit,
      }
      const eligible = exclusions.length === 0
      if (eligible && cap) {
        reasons.push(`${service === 'repair' ? 'Repairs' : 'Produces'} ${req.product_category} with capacity for ${cap.weekly_capacity_units} units a week`)
        if (route === 'repair') reasons.push('Repair extends the life of an existing item: no new product is made')
        for (const p of planned)
          reasons.push(`Uses ${fmt(p.planned_qty)} ${p.unit} ${p.condition} ${p.name} (grade ${p.quality_grade})`)
        if (route === 'recovered_production' && needed)
          reasons.push(`Recovered material covers ${Math.round(conservation * 100)}% of the estimated ${fmt(needed)} ${unit}`)
        reasons.push(
          daysToDeadline === null
            ? `Estimated ${estimatedDays} days; no deadline given`
            : `Estimated ${estimatedDays} days; deadline in ${daysToDeadline} days`,
        )
        if (location === 1) reasons.push(`Same district: ${w.location_district}`)
        else if (location !== null) reasons.push(`Different district (${w.location_district})${w.offers_delivery ? '; offers delivery' : ''}`)
        else reasons.push('Location not provided, so it is not scored')
      }
      results.push({
        workshop_id: w.id,
        workshop_name: w.name,
        route,
        eligible,
        score: eligible ? weightedScore(components) : null,
        score_components: components,
        material_summary: eligible ? planned : [],
        reasons,
        exclusion_reasons: exclusions,
      })
    }
  }

  return results.sort(
    (a, b) =>
      Number(b.eligible) - Number(a.eligible) ||
      (b.score ?? 0) - (a.score ?? 0) ||
      a.workshop_name.localeCompare(b.workshop_name) ||
      a.route.localeCompare(b.route),
  )
}
