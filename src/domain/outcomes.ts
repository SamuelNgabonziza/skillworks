// Financial and material outcome calculations for quotation comparison. They mirror the
// authoritative SQL in confirm_order_completion(), which records outcomes from measured usage.
import { daysBetween, deliveryScore, locationScore, NEUTRAL, round, weightedScore } from '../../supabase/functions/_shared/matching.ts'
import type { Route, Unit } from '../../supabase/functions/_shared/matching.ts'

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
