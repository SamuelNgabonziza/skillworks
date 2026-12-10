import { describe, expect, it } from 'vitest'
import { commission, computeOutcome, rankQuotations, summarizeImpactRecords, type ImpactSummaryRecord, type QuoteInput } from '../../src/domain/outcomes.ts'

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

  it('calculates only a comparable illustrative furniture timber reduction', () => {
    const newTimber: QuoteInput = {
      ...base,
      id: 'new-timber',
      route: 'new_production',
      total_price_ugx: 100000,
      baseline_new_material_qty: null,
      baseline_unit: null,
      materials: [{ condition: 'new', unit: 'kg', quantity: 20 }],
    }
    const reclaimedTimber: QuoteInput = {
      ...base,
      id: 'reclaimed-timber',
      route: 'recovered_production',
      total_price_ugx: 90000,
      baseline_new_material_qty: 20,
      baseline_unit: 'kg',
      materials: [
        { condition: 'recovered', unit: 'kg', quantity: 15 },
        { condition: 'new', unit: 'kg', quantity: 5 },
      ],
    }
    expect(computeOutcome(reclaimedTimber, 0.05, newTimber)).toMatchObject({
      baseline_new_qty: 20,
      new_qty: 5,
      recovered_qty: 15,
      reduction_pct: 75,
    })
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

  it('keeps material totals separate by unit and separates demo outcomes from customer-confirmed records', () => {
    const records: ImpactSummaryRecord[] = [
      {
        is_demo: true, product_category: 'bags', request_type: 'production',
        material_breakdown: [
          { material_type: 'cotton_canvas', unit: 'kg', new_qty: 1, recovered_qty: 3, baseline_new_qty: 4, reduction_qty: 3, reduction_pct: 75 },
        ],
        material_totals: [
          { unit: 'kg', new_qty: 1, recovered_qty: 3, baseline_new_qty: 4, reduction_qty: 3, reduction_pct: 75 },
          { unit: 'pieces', new_qty: 2, recovered_qty: 0, baseline_new_qty: null, reduction_qty: null, reduction_pct: null },
        ],
        unit: 'kg', actual_new_material_qty: 1, recovered_material_qty: 3, baseline_new_material_qty: 4,
        new_material_reduction_qty: 3, new_material_reduction_pct: 75, customer_savings_ugx: 40000,
        artisan_proceeds_ugx: 228000, commission_ugx: 12000,
      },
      {
        is_demo: false, product_category: 'bags', request_type: 'production',
        material_breakdown: [{ material_type: 'linen', unit: 'm', new_qty: 0, recovered_qty: 2, baseline_new_qty: null, reduction_qty: null, reduction_pct: null }],
        material_totals: [
          { unit: 'm', new_qty: 0, recovered_qty: 2, baseline_new_qty: null, reduction_qty: null, reduction_pct: null },
        ],
        unit: 'm', actual_new_material_qty: 0, recovered_material_qty: 2, baseline_new_material_qty: null,
        new_material_reduction_qty: null, new_material_reduction_pct: null, customer_savings_ugx: null,
        artisan_proceeds_ugx: 10000, commission_ugx: 500,
      },
    ]

    const result = summarizeImpactRecords(records)
    expect(result.demonstration).toMatchObject({
      orders: 1,
      savings_ugx: 40000,
      proceeds_ugx: 228000,
      units: [
        { unit: 'kg', new_qty: 1, recovered_qty: 3, baseline_new_qty: 4, reduction_qty: 3, reduction_pct: 75 },
        { unit: 'pieces', new_qty: 2, recovered_qty: 0, comparable_orders: 0, reduction_pct: null },
      ],
      material_breakdown: [
        { material_type: 'cotton_canvas', unit: 'kg', new_qty: 1, recovered_qty: 3, baseline_new_qty: 4, reduction_qty: 3, reduction_pct: 75, comparable_orders: 1 },
      ],
    })
    expect(result.customerConfirmed).toMatchObject({
      orders: 1,
      savings_ugx: null,
      proceeds_ugx: 10000,
      units: [{ unit: 'm', new_qty: 0, recovered_qty: 2, comparable_orders: 0, reduction_pct: null }],
      material_breakdown: [{ material_type: 'linen', unit: 'm', new_qty: 0, recovered_qty: 2, baseline_new_qty: null, reduction_qty: null, reduction_pct: null, comparable_orders: 0 }],
    })
  })

  it('preserves above-baseline new-material use instead of presenting it as a reduction', () => {
    const result = summarizeImpactRecords([{
      is_demo: false,
      product_category: 'bags',
      request_type: 'production',
      material_breakdown: [],
      material_totals: [{ unit: 'kg', new_qty: 5, recovered_qty: 0, baseline_new_qty: 4, reduction_qty: -1, reduction_pct: -25 }],
      unit: 'kg',
      actual_new_material_qty: 5,
      recovered_material_qty: 0,
      baseline_new_material_qty: 4,
      new_material_reduction_qty: -1,
      new_material_reduction_pct: -25,
      customer_savings_ugx: null,
      artisan_proceeds_ugx: 10000,
      commission_ugx: 500,
    }])

    expect(result.customerConfirmed.units).toMatchObject([
      { unit: 'kg', new_qty: 5, baseline_new_qty: 4, reduction_qty: -1, reduction_pct: -25 },
    ])
  })

  it('withholds summary reductions when only some orders have comparable baselines', () => {
    const records: ImpactSummaryRecord[] = [
      {
        is_demo: false,
        product_category: 'furniture',
        request_type: 'production',
        material_breakdown: [
          { material_type: 'timber', unit: 'kg', new_qty: 1, recovered_qty: 2, baseline_new_qty: 4, reduction_qty: 3, reduction_pct: 75 },
        ],
        material_totals: [
          { unit: 'kg', new_qty: 1, recovered_qty: 2, baseline_new_qty: 4, reduction_qty: 3, reduction_pct: 75 },
        ],
        unit: 'kg',
        actual_new_material_qty: 1,
        recovered_material_qty: 2,
        baseline_new_material_qty: 4,
        new_material_reduction_qty: 3,
        new_material_reduction_pct: 75,
        customer_savings_ugx: null,
        artisan_proceeds_ugx: 10000,
        commission_ugx: 500,
      },
      {
        is_demo: false,
        product_category: 'furniture',
        request_type: 'production',
        material_breakdown: [
          { material_type: 'timber', unit: 'kg', new_qty: 2, recovered_qty: 0, baseline_new_qty: null, reduction_qty: null, reduction_pct: null },
        ],
        material_totals: [
          { unit: 'kg', new_qty: 2, recovered_qty: 0, baseline_new_qty: null, reduction_qty: null, reduction_pct: null },
        ],
        unit: 'kg',
        actual_new_material_qty: 2,
        recovered_material_qty: 0,
        baseline_new_material_qty: null,
        new_material_reduction_qty: null,
        new_material_reduction_pct: null,
        customer_savings_ugx: null,
        artisan_proceeds_ugx: 10000,
        commission_ugx: 500,
      },
    ]

    const summary = summarizeImpactRecords(records).customerConfirmed
    expect(summary.units).toEqual([
      {
        unit: 'kg',
        new_qty: 3,
        recovered_qty: 2,
        baseline_new_qty: null,
        reduction_qty: null,
        comparable_orders: 1,
        orders_with_unit: 2,
        reduction_pct: null,
      },
    ])
    expect(summary.material_breakdown).toEqual([
      {
        material_type: 'timber',
        unit: 'kg',
        new_qty: 3,
        recovered_qty: 2,
        baseline_new_qty: null,
        reduction_qty: null,
        reduction_pct: null,
        comparable_orders: 1,
        orders_with_type: 2,
      },
    ])
  })

  it('counts completed furniture repairs and preserves each material type and unit', () => {
    const result = summarizeImpactRecords([{
      is_demo: false,
      product_category: 'furniture',
      request_type: 'repair',
      material_breakdown: [
        { material_type: 'timber', unit: 'kg', new_qty: 1, recovered_qty: 3, baseline_new_qty: 20, reduction_qty: 15, reduction_pct: 75 },
        { material_type: 'upholstery_fabric', unit: 'm', new_qty: 0, recovered_qty: 2, baseline_new_qty: null, reduction_qty: null, reduction_pct: null },
      ],
      material_totals: [
        { unit: 'kg', new_qty: 1, recovered_qty: 3, baseline_new_qty: null, reduction_qty: null, reduction_pct: null },
        { unit: 'm', new_qty: 0, recovered_qty: 2, baseline_new_qty: null, reduction_qty: null, reduction_pct: null },
      ],
      unit: 'kg',
      actual_new_material_qty: 1,
      recovered_material_qty: 3,
      baseline_new_material_qty: null,
      new_material_reduction_qty: null,
      new_material_reduction_pct: null,
      customer_savings_ugx: null,
      artisan_proceeds_ugx: 10000,
      commission_ugx: 500,
    }])

    expect(result.customerConfirmed.completed_furniture_repairs).toBe(1)
    expect(result.customerConfirmed.material_breakdown).toEqual([
      { material_type: 'timber', unit: 'kg', new_qty: 1, recovered_qty: 3, baseline_new_qty: 20, reduction_qty: 15, reduction_pct: 75, comparable_orders: 1, orders_with_type: 1 },
      { material_type: 'upholstery_fabric', unit: 'm', new_qty: 0, recovered_qty: 2, baseline_new_qty: null, reduction_qty: null, reduction_pct: null, comparable_orders: 0, orders_with_type: 1 },
    ])
    expect(result.customerConfirmed.units.map((unit) => unit.unit)).toEqual(['kg', 'm'])
  })
})
