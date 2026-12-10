// Financial and material outcome calculations for quotation comparison. They mirror the
// authoritative SQL in confirm_order_completion(), which records outcomes from measured usage.
import { daysBetween, deliveryScore, locationScore, NEUTRAL, round, weightedScore } from '../../supabase/functions/_shared/matching.ts'
import type { Route, Unit } from '../../supabase/functions/_shared/matching.ts'
import type { Json } from '../types/database.types.ts'

export interface MaterialUnitTotal {
  unit: Unit
  new_qty: number
  recovered_qty: number
  baseline_new_qty: number | null
  reduction_qty: number | null
  reduction_pct: number | null
}

interface ImpactMaterialSource {
  material_totals: Json | undefined
  material_breakdown: Json | undefined
  unit: Unit | null
  actual_new_material_qty: number
  recovered_material_qty: number
  baseline_new_material_qty: number | null
  new_material_reduction_qty: number | null
  new_material_reduction_pct: number | null
}

export interface ImpactSummaryRecord extends ImpactMaterialSource {
  is_demo: boolean
  product_category: string | null
  request_type: 'production' | 'repair'
  customer_savings_ugx: number | null
  artisan_proceeds_ugx: number
  commission_ugx: number
}

export interface ImpactUnitSummary {
  unit: Unit
  new_qty: number
  recovered_qty: number
  baseline_new_qty: number | null
  reduction_qty: number | null
  comparable_orders: number
  orders_with_unit: number
  reduction_pct: number | null
}

export interface ImpactGroupSummary {
  orders: number
  completed_furniture_repairs: number
  savings_ugx: number | null
  savings_orders: number
  proceeds_ugx: number | null
  commission_ugx: number | null
  units: ImpactUnitSummary[]
  material_breakdown: MaterialBreakdownSummary[]
}

export interface MaterialBreakdown {
  material_type: string
  unit: Unit
  new_qty: number
  recovered_qty: number
  baseline_new_qty: number | null
  reduction_qty: number | null
  reduction_pct: number | null
}

export interface MaterialBreakdownSummary extends MaterialBreakdown {
  comparable_orders: number
  orders_with_type: number
}

function isUnit(value: Json | undefined): value is Unit {
  return value === 'kg' || value === 'm' || value === 'pieces'
}

function asNumber(value: Json | undefined): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function parseMaterialUnitTotals(value: Json | undefined): MaterialUnitTotal[] {
  if (!Array.isArray(value)) return []
  const totals: MaterialUnitTotal[] = []
  for (const item of value) {
    if (item === null || typeof item !== 'object' || Array.isArray(item) || !isUnit(item.unit)) continue
    const newQty = asNumber(item.new_qty)
    const recoveredQty = asNumber(item.recovered_qty)
    if (newQty === null || recoveredQty === null || newQty < 0 || recoveredQty < 0) continue
    totals.push({
      unit: item.unit,
      new_qty: newQty,
      recovered_qty: recoveredQty,
      baseline_new_qty: asNumber(item.baseline_new_qty),
      reduction_qty: asNumber(item.reduction_qty),
      reduction_pct: asNumber(item.reduction_pct),
    })
  }
  return totals
}

export function materialTotalsForImpact(record: ImpactMaterialSource): MaterialUnitTotal[] {
  const totals = parseMaterialUnitTotals(record.material_totals)
  if (totals.length || !record.unit) return totals
  return [{
    unit: record.unit,
    new_qty: Number(record.actual_new_material_qty),
    recovered_qty: Number(record.recovered_material_qty),
    baseline_new_qty: record.baseline_new_material_qty === null ? null : Number(record.baseline_new_material_qty),
    reduction_qty: record.new_material_reduction_qty === null ? null : Number(record.new_material_reduction_qty),
    reduction_pct: record.new_material_reduction_pct === null ? null : Number(record.new_material_reduction_pct),
  }]
}

export function parseMaterialBreakdown(value: Json | undefined): MaterialBreakdown[] {
  if (!Array.isArray(value)) return []
  const breakdown: MaterialBreakdown[] = []
  for (const item of value) {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) continue
    const newQty = asNumber(item.new_qty)
    const recoveredQty = asNumber(item.recovered_qty)
    if (
      typeof item.material_type !== 'string' || !item.material_type.trim() ||
      !isUnit(item.unit) || newQty === null || newQty < 0 || recoveredQty === null || recoveredQty < 0
    ) continue
    breakdown.push({
      material_type: item.material_type,
      unit: item.unit,
      new_qty: newQty,
      recovered_qty: recoveredQty,
      baseline_new_qty: asNumber(item.baseline_new_qty),
      reduction_qty: asNumber(item.reduction_qty),
      reduction_pct: asNumber(item.reduction_pct),
    })
  }
  return breakdown
}

export function materialBreakdownForImpact(record: ImpactMaterialSource): MaterialBreakdown[] {
  return parseMaterialBreakdown(record.material_breakdown)
}

function summarizeImpactGroup(records: ImpactSummaryRecord[]): ImpactGroupSummary {
  const units = new Map<Unit, {
    new_qty: number
    recovered_qty: number
    baseline_new_qty: number
    reduction_qty: number
    comparable_orders: number
    orders_with_unit: number
  }>()
  const materialBreakdown = new Map<string, {
    new_qty: number
    recovered_qty: number
    baseline_new_qty: number
    reduction_qty: number
    comparable_orders: number
    orders_with_type: number
  }>()
  for (const record of records) {
    for (const row of materialTotalsForImpact(record)) {
      const current = units.get(row.unit) ?? {
        new_qty: 0,
        recovered_qty: 0,
        baseline_new_qty: 0,
        reduction_qty: 0,
        comparable_orders: 0,
        orders_with_unit: 0,
      }
      current.new_qty += row.new_qty
      current.recovered_qty += row.recovered_qty
      current.orders_with_unit++
      if (row.baseline_new_qty !== null && row.reduction_qty !== null) {
        current.baseline_new_qty += row.baseline_new_qty
        current.reduction_qty += row.reduction_qty
        current.comparable_orders++
      }
      units.set(row.unit, current)
    }
    for (const row of materialBreakdownForImpact(record)) {
      const key = `${row.material_type}\u0000${row.unit}`
      const current = materialBreakdown.get(key) ?? {
        new_qty: 0,
        recovered_qty: 0,
        baseline_new_qty: 0,
        reduction_qty: 0,
        comparable_orders: 0,
        orders_with_type: 0,
      }
      current.new_qty += row.new_qty
      current.recovered_qty += row.recovered_qty
      current.orders_with_type++
      if (row.baseline_new_qty !== null && row.reduction_qty !== null) {
        current.baseline_new_qty += row.baseline_new_qty
        current.reduction_qty += row.reduction_qty
        current.comparable_orders++
      }
      materialBreakdown.set(key, current)
    }
  }
  const savings = records.filter((record) => record.customer_savings_ugx !== null)
  return {
    orders: records.length,
    completed_furniture_repairs: records.filter((record) => record.product_category === 'furniture' && record.request_type === 'repair').length,
    savings_ugx: savings.length ? savings.reduce((sum, record) => sum + Number(record.customer_savings_ugx), 0) : null,
    savings_orders: savings.length,
    proceeds_ugx: records.length ? records.reduce((sum, record) => sum + record.artisan_proceeds_ugx, 0) : null,
    commission_ugx: records.length ? records.reduce((sum, record) => sum + record.commission_ugx, 0) : null,
    units: [...units.entries()].map(([unit, total]) => {
      const fullyComparable = total.comparable_orders === total.orders_with_unit
      return {
        unit,
        ...total,
        baseline_new_qty: fullyComparable ? total.baseline_new_qty : null,
        reduction_qty: fullyComparable ? total.reduction_qty : null,
        reduction_pct: fullyComparable && total.comparable_orders > 0 && total.baseline_new_qty > 0
          ? (total.reduction_qty / total.baseline_new_qty) * 100
          : null,
      }
    }),
    material_breakdown: [...materialBreakdown.entries()].map(([key, total]) => {
      const [material_type, unit] = key.split('\u0000') as [string, Unit]
      return {
        material_type,
        unit,
        ...total,
        baseline_new_qty: total.comparable_orders === total.orders_with_type ? total.baseline_new_qty : null,
        reduction_qty: total.comparable_orders === total.orders_with_type ? total.reduction_qty : null,
        reduction_pct: total.comparable_orders === total.orders_with_type && total.comparable_orders > 0 && total.baseline_new_qty > 0
          ? total.reduction_qty / total.baseline_new_qty * 100
          : null,
      }
    }).sort((a, b) => a.unit.localeCompare(b.unit) || a.material_type.localeCompare(b.material_type)),
  }
}

export function summarizeImpactRecords(records: ImpactSummaryRecord[]) {
  return {
    demonstration: summarizeImpactGroup(records.filter((record) => record.is_demo)),
    customerConfirmed: summarizeImpactGroup(records.filter((record) => !record.is_demo)),
  }
}

export interface OutcomeMaterial {
  condition: 'new' | 'recovered'
  unit: Unit
  quantity: number
}

export interface QuoteInput {
  id: string
  workshop_id: string
  route: Route
  total_price_ugx: number
  expected_completion_date: string
  valid_until: string
  baseline_new_material_qty: number | null
  baseline_unit: Unit | null
  materials: OutcomeMaterial[]
  workshop_district: string | null
  offers_delivery: boolean
}

export interface Outcome {
  commission_ugx: number
  artisan_proceeds_ugx: number
  conventional_price_ugx: number | null
  savings_ugx: number | null
  unit: Unit | null
  baseline_new_qty: number | null
  new_qty: number
  recovered_qty: number
  reduction_qty: number | null
  reduction_pct: number | null
}

export function commission(value: number, rate: number): number {
  return Math.round(value * rate)
}

export function primaryUnit(baselineUnit: Unit | null, materials: OutcomeMaterial[]): Unit | null {
  if (baselineUnit) return baselineUnit
  const totals = new Map<Unit, number>()
  for (const m of materials) totals.set(m.unit, (totals.get(m.unit) ?? 0) + m.quantity)
  let best: Unit | null = null
  for (const [unit, qty] of totals) if (best === null || qty > (totals.get(best) ?? 0)) best = unit
  return best
}

export function totals(materials: OutcomeMaterial[], unit: Unit | null) {
  const inUnit = materials.filter((m) => m.unit === unit)
  return {
    new: round(inUnit.filter((m) => m.condition === 'new').reduce((s, m) => s + m.quantity, 0)),
    recovered: round(inUnit.filter((m) => m.condition === 'recovered').reduce((s, m) => s + m.quantity, 0)),
  }
}

/** The same workshop's new-material quotation for the same request: the comparable conventional option. */
export function conventionalFor(quote: QuoteInput, all: QuoteInput[]): QuoteInput | null {
  return all.find((q) => q.id !== quote.id && q.workshop_id === quote.workshop_id && q.route === 'new_production') ?? null
}

export function computeOutcome(
  input: {
    total_price_ugx: number
    route: Route
    baseline_new_material_qty: number | null
    baseline_unit: Unit | null
    materials: OutcomeMaterial[]
  },
  rate: number,
  conventional: { total_price_ugx: number; materials: OutcomeMaterial[] } | null,
): Outcome {
  const unit = primaryUnit(input.baseline_unit, input.materials)
  const t = totals(input.materials, unit)
  let baseline = input.baseline_new_material_qty
  if (baseline === null && conventional) {
    const conv = totals(conventional.materials, unit)
    baseline = conventional.materials.some((m) => m.condition === 'new' && m.unit === unit) ? conv.new : null
  }
  const conventionalPrice = input.route !== 'new_production' && conventional ? conventional.total_price_ugx : null
  const fee = commission(input.total_price_ugx, rate)
  const reduction = baseline === null ? null : round(baseline - t.new)
  return {
    commission_ugx: fee,
    artisan_proceeds_ugx: input.total_price_ugx - fee,
    conventional_price_ugx: conventionalPrice,
    savings_ugx: conventionalPrice === null ? null : conventionalPrice - input.total_price_ugx,
    unit,
    baseline_new_qty: baseline,
    new_qty: t.new,
    recovered_qty: t.recovered,
    reduction_qty: reduction,
    reduction_pct: baseline !== null && baseline > 0 && reduction !== null ? Math.round((reduction / baseline) * 10000) / 100 : null,
  }
}

export interface RankedQuote {
  quote: QuoteInput
  eligible: boolean
  exclusion: string | null
  score: number | null
  components: { cost: number; conservation: number; delivery: number; location: number; missing: string[] }
  outcome: Outcome
}

/** Ranks confirmed quotations with the same weights as matching, now using real prices. */
export function rankQuotations(
  quotes: QuoteInput[],
  request: { budget_ugx: number | null; budget_is_mandatory: boolean; deadline: string | null; location_district: string | null },
  rate: number,
  todayIso: string,
): RankedQuote[] {
  const exclusionOf = (q: QuoteInput) => {
    if (q.valid_until < todayIso) return 'Quotation has expired'
    if (request.budget_is_mandatory && request.budget_ugx !== null && q.total_price_ugx > request.budget_ugx)
      return 'Exceeds your mandatory budget'
    return null
  }
  const eligiblePrices = quotes.filter((q) => !exclusionOf(q)).map((q) => q.total_price_ugx)
  const minPrice = eligiblePrices.length ? Math.min(...eligiblePrices) : null
  const daysToDeadline = request.deadline ? daysBetween(todayIso, request.deadline) : null

  return quotes
    .map((q): RankedQuote => {
      const exclusion = exclusionOf(q)
      const unit = primaryUnit(q.baseline_unit, q.materials)
      const t = totals(q.materials, unit)
      const missing: string[] = []
      const delivery = deliveryScore(daysBetween(todayIso, q.expected_completion_date), daysToDeadline)
      if (delivery === null) missing.push('delivery: no deadline given')
      const location = locationScore(request.location_district, q.workshop_district, q.offers_delivery)
      if (location === null) missing.push('location: district not provided')
      const components = {
        cost: minPrice === null ? NEUTRAL : round(minPrice / q.total_price_ugx, 4),
        conservation: q.route === 'repair' ? 1 : t.new + t.recovered > 0 ? round(t.recovered / (t.new + t.recovered), 4) : 0,
        delivery: delivery ?? NEUTRAL,
        location: location ?? NEUTRAL,
        missing,
      }
      return {
        quote: q,
        eligible: exclusion === null,
        exclusion,
        score: exclusion === null ? weightedScore(components) : null,
        components,
        outcome: computeOutcome(q, rate, conventionalFor(q, quotes)),
      }
    })
    .sort((a, b) => Number(b.eligible) - Number(a.eligible) || (b.score ?? 0) - (a.score ?? 0) || a.quote.total_price_ugx - b.quote.total_price_ugx)
}
