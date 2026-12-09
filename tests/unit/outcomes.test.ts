import { describe, expect, it } from 'vitest'
import { commission, computeOutcome, rankQuotations, type QuoteInput } from '../../src/domain/outcomes.ts'

const base = { workshop_id: 'w1', expected_completion_date: '2027-01-10', valid_until: '2027-01-08', workshop_district: 'Kampala', offers_delivery: false }
const conventional: QuoteInput = {
  ...base, id: 'conv', route: 'new_production', total_price_ugx: 280000, baseline_new_material_qty: null, baseline_unit: null,
  materials: [{ condition: 'new', unit: 'kg', quantity: 4 }],
}
const circular: QuoteInput = {
  ...base, id: 'circ', route: 'recovered_production', total_price_ugx: 240000, baseline_new_material_qty: 4, baseline_unit: 'kg',
  materials: [{ condition: 'recovered', unit: 'kg', quantity: 3 }, { condition: 'new', unit: 'kg', quantity: 1 }],
}
const request = { budget_ugx: null, budget_is_mandatory: false, deadline: '2027-01-15', location_district: 'Kampala' }

describe('financial and material outcomes', () => {
  it('reproduces the demonstration fixture', () => {
    const o = computeOutcome(circular, 0.05, conventional)
    expect(o).toEqual({
      commission_ugx: 12000, artisan_proceeds_ugx: 228000, conventional_price_ugx: 280000, savings_ugx: 40000,
      unit: 'kg', baseline_new_qty: 4, new_qty: 1, recovered_qty: 3, reduction_qty: 3, reduction_pct: 75,
    })
  })

  it('derives the baseline from the conventional quotation when none is declared', () => {
    const o = computeOutcome({ ...circular, baseline_new_material_qty: null, baseline_unit: null }, 0.05, conventional)
    expect(o.baseline_new_qty).toBe(4)
    expect(o.reduction_pct).toBe(75)
  })

  it('reports missing baselines as unavailable rather than zero', () => {
    const o = computeOutcome({ ...circular, baseline_new_material_qty: null, baseline_unit: null }, 0.05, null)
    expect(o).toMatchObject({ baseline_new_qty: null, reduction_qty: null, reduction_pct: null, savings_ugx: null, conventional_price_ugx: null })
  })

  it('does not claim savings for the conventional option itself', () => {
    expect(computeOutcome(conventional, 0.05, null).savings_ugx).toBeNull()
  })

  it('rounds commission to whole shillings', () => {
    expect(commission(240000, 0.05)).toBe(12000)
    expect(commission(123457, 0.05)).toBe(6173)
    expect(commission(10, 0)).toBe(0)
  })

  it('ranks quotations with price, conservation, delivery and location', () => {
    const ranked = rankQuotations([conventional, circular], request, 0.05, '2027-01-01')
    expect(ranked[0].quote.id).toBe('circ')
    expect(ranked[0].components.cost).toBe(1)
    expect(ranked[1].components.cost).toBeCloseTo(240000 / 280000, 4)
    expect(ranked[0].components.conservation).toBe(0.75)
  })

  it('excludes quotations over a mandatory budget or expired', () => {
    const ranked = rankQuotations([conventional, circular], { ...request, budget_ugx: 250000, budget_is_mandatory: true }, 0.05, '2027-01-01')
    expect(ranked.find((r) => r.quote.id === 'conv')).toMatchObject({ eligible: false, exclusion: 'Exceeds your mandatory budget' })
    const expired = rankQuotations([circular], request, 0.05, '2027-02-01')
    expect(expired[0]).toMatchObject({ eligible: false, exclusion: 'Quotation has expired' })
  })
})
