import { describe, expect, it } from 'vitest'
import {
  deliveryScore, isWoodMaterial, locationScore, materialTypeMatches, matchRequest, parseFurnitureDimensionsCm, weightedScore,
  type MatchMaterial, type MatchRequest, type MatchWorkshop,
} from '../../supabase/functions/_shared/matching.ts'

const today = '2027-01-01'
const request: MatchRequest = {
  request_type: 'production', product_category: 'bags', quantity: 20, required_materials: ['canvas'],
  dimensions: null, required_specialties: [], existing_item_available: false,
  material_preference: 'prefer_recovered', deadline: '2027-01-15', location_district: 'Kampala',
}
const mat = (over: Partial<MatchMaterial>): MatchMaterial => ({
  id: over.id ?? 'm', name: 'Canvas', material_type: 'cotton_canvas', condition: 'recovered', unit: 'kg',
  quantity_available: 10, quantity_reserved: 0, quality_grade: 'A', suitable_for: ['bags'], structural_suitable: false, ...over,
})
const shop = (over: Partial<MatchWorkshop> = {}): MatchWorkshop => ({
  id: 'w1', name: 'Bag Works', location_district: 'Kampala', offers_delivery: false, is_accepting_orders: true,
  capabilities: [{ product_category: 'bags', service: 'production', weekly_capacity_units: 50, min_lead_time_days: 2, material_per_unit: 0.2, material_unit: 'kg', specialties: [], max_length_cm: null, max_width_cm: null, max_height_cm: null }],
  materials: [mat({ id: 'rec', condition: 'recovered', quantity_available: 3 }), mat({ id: 'new', condition: 'new', name: 'New canvas' })],
  ...over,
})
const byRoute = (results: ReturnType<typeof matchRequest>, route: string) => results.find((r) => r.route === route)!

describe('matching engine', () => {
  it('plans recovered material first and tops up with new material', () => {
    const results = matchRequest(request, [shop()], today)
    const circular = byRoute(results, 'recovered_production')
    expect(circular.eligible).toBe(true)
    expect(circular.material_summary.map((p) => [p.material_id, p.planned_qty])).toEqual([['rec', 3], ['new', 1]])
    expect(circular.score_components.needed_qty).toBe(4)
    expect(circular.score_components.conservation).toBe(0.75)
    expect(circular.reasons.join(' ')).toMatch(/covers 75%/)
    const conventional = byRoute(results, 'new_production')
    expect(conventional.score_components.conservation).toBe(0)
    expect(results[0].route).toBe('recovered_production')
  })

  it('computes the weighted score with neutral values for missing data', () => {
    const circular = byRoute(matchRequest(request, [shop()], today), 'recovered_production')
    // estimated 2 + ceil(20/50*7)=3 → 5 days of 14: delivery = 0.5 + 0.5 * 9/14
    const delivery = 0.5 + 0.5 * (9 / 14)
    expect(circular.score_components.delivery).toBeCloseTo(delivery, 4)
    expect(circular.score).toBeCloseTo(0.35 * 0.5 + 0.35 * 0.75 + 0.2 * delivery + 0.1 * 1, 4)
    expect(circular.score_components.missing).toContain('cost: no price until the artisan quotes')
  })

  it('excludes incompatible materials', () => {
    const results = matchRequest({ ...request, required_materials: ['leather'] }, [shop()], today)
    expect(results.every((r) => !r.eligible)).toBe(true)
    expect(byRoute(results, 'recovered_production').exclusion_reasons).toContain('No compatible recovered material in stock')
    const unsuitable = matchRequest(request, [shop({ materials: [mat({ id: 'x', suitable_for: ['clothing'] })] })], today)
    expect(unsuitable.every((r) => !r.eligible)).toBe(true)
    const gradeC = matchRequest(request, [shop({ materials: [mat({ id: 'c', quality_grade: 'C' })] })], today)
    expect(gradeC.every((r) => !r.eligible)).toBe(true)
  })

  it('excludes insufficient and reserved inventory', () => {
    const results = matchRequest(request, [shop({ materials: [mat({ id: 'rec', quantity_available: 3, quantity_reserved: 1 })] })], today)
    const circular = byRoute(results, 'recovered_production')
    expect(circular.eligible).toBe(false)
    expect(circular.exclusion_reasons[0]).toBe('Not enough unreserved compatible material for the 4 kg needed')
    expect(circular.exclusion_reasons.join(' ')).not.toMatch(/\b2\b/)
  })

  it('never tops up recovered-only requests with new material', () => {
    const short = shop({ materials: [mat({ id: 'rec', quantity_available: 3 }), mat({ id: 'new', condition: 'new', quantity_available: 10 })] })
    const [only] = matchRequest({ ...request, material_preference: 'recovered_only' }, [short], today)
    expect(only.eligible).toBe(false)
    expect(only.exclusion_reasons).toContain('Not enough unreserved compatible material for the 4 kg needed')
  })

  it('excludes missing capability, closed workshops and impossible deadlines', () => {
    const noCap = matchRequest(request, [shop({ capabilities: [] })], today)
    expect(noCap[0].exclusion_reasons).toContain('No production capability for bags')
    const closed = matchRequest(request, [shop({ is_accepting_orders: false })], today)
    expect(closed[0].exclusion_reasons).toContain('Workshop is not accepting orders')
    const rushed = matchRequest({ ...request, deadline: '2027-01-03' }, [shop()], today)
    expect(rushed[0].exclusion_reasons[0]).toMatch(/Needs about 5 days but the deadline is in 2 days/)
    const undeclared = matchRequest(request, [shop({ capabilities: [{ product_category: 'bags', service: 'production', weekly_capacity_units: 50, min_lead_time_days: 2, material_per_unit: null, material_unit: null, specialties: [], max_length_cm: null, max_width_cm: null, max_height_cm: null }] })], today)
    expect(undeclared[0].exclusion_reasons[0]).toMatch(/not declared material use/)
  })

  it('respects material preferences and routes repairs separately', () => {
    expect(matchRequest({ ...request, material_preference: 'recovered_only' }, [shop()], today).map((r) => r.route)).toEqual(['recovered_production'])
    expect(matchRequest({ ...request, material_preference: 'new_only' }, [shop()], today).map((r) => r.route)).toEqual(['new_production'])
    const repairShop = shop({ capabilities: [{ product_category: 'bags', service: 'repair', weekly_capacity_units: 20, min_lead_time_days: 1, material_per_unit: null, material_unit: null, specialties: [], max_length_cm: null, max_width_cm: null, max_height_cm: null }] })
    const repair = matchRequest({ ...request, request_type: 'repair', quantity: 1, existing_item_available: true }, [repairShop], today)
    expect(repair).toHaveLength(1)
    expect(repair[0]).toMatchObject({ route: 'repair', eligible: true })
    expect(repair[0].score_components.conservation).toBe(1)
  })

  it('never invents location data', () => {
    const results = matchRequest({ ...request, location_district: null }, [shop()], today)
    expect(results[0].score_components.location).toBe(0.5)
    expect(results[0].score_components.missing).toContain('location: district not provided')
    expect(locationScore('Kampala', 'Wakiso', true)).toBe(0.6)
    expect(locationScore('Kampala', 'Wakiso', false)).toBe(0.3)
    expect(locationScore('kampala ', 'Kampala', false)).toBe(1)
    expect(locationScore(null, 'Kampala', false)).toBeNull()
  })

  it('is deterministic and ranks higher conservation first', () => {
    const other = shop({ id: 'w2', name: 'All New Ltd', materials: [mat({ id: 'n2', condition: 'new' })] })
    const a = matchRequest(request, [other, shop()], today)
    const b = matchRequest(request, [shop(), other], today)
    expect(a).toEqual(b)
    expect(a[0]).toMatchObject({ workshop_id: 'w1', route: 'recovered_production' })
  })

  it('has correct helper behaviour', () => {
    expect(materialTypeMatches([], { material_type: 'denim', name: 'Denim' })).toBe(true)
    expect(materialTypeMatches(['canvas fabric'], { material_type: 'cotton_canvas', name: 'x' })).toBe(true)
    expect(materialTypeMatches(['fabric'], { material_type: 'denim', name: 'Denim' })).toBe(true)
    expect(materialTypeMatches(['leather'], { material_type: 'denim', name: 'Denim' })).toBe(false)
    expect(deliveryScore(null, 10)).toBeNull()
    expect(deliveryScore(10, 10)).toBe(0.5)
    expect(deliveryScore(0, 10)).toBe(1)
    expect(weightedScore({ cost: 1, conservation: 1, delivery: 1, location: 1 })).toBe(1)
  })

  it('only matches furniture when declared dimensions, skills and material suitability fit', () => {
    const furnitureRequest: MatchRequest = {
      ...request,
      product_category: 'furniture',
      quantity: 1,
      dimensions: '100 × 60 × 75 cm',
      required_materials: ['reclaimed timber'],
      required_specialties: ['carpentry'],
    }
    const furnitureShop = shop({
      name: 'Furniture Workshop',
      capabilities: [{
        product_category: 'furniture', service: 'production', weekly_capacity_units: 5, min_lead_time_days: 3,
        material_per_unit: 20, material_unit: 'kg', specialties: ['carpentry'],
        max_length_cm: 120, max_width_cm: 80, max_height_cm: 100,
      }],
      materials: [
        mat({ id: 'reclaimed', name: 'Reclaimed timber', material_type: 'timber', condition: 'recovered', suitable_for: ['furniture'], quantity_available: 15, structural_suitable: true }),
        mat({ id: 'new', name: 'New timber', material_type: 'timber', condition: 'new', suitable_for: ['furniture'], quantity_available: 20 }),
      ],
    })
    const circular = byRoute(matchRequest(furnitureRequest, [furnitureShop], today), 'recovered_production')
    expect(circular).toMatchObject({ eligible: true, score_components: { needed_qty: 20, conservation: 0.75 } })
    expect(circular.material_summary.map((item) => [item.condition, item.planned_qty])).toEqual([['recovered', 15], ['new', 5]])
    expect(byRoute(matchRequest(furnitureRequest, [furnitureShop], today), 'new_production').material_summary)
      .toMatchObject([{ condition: 'new', planned_qty: 20 }])

    const unconfirmed = shop({
      capabilities: furnitureShop.capabilities,
      materials: [mat({ id: 'wood', material_type: 'reclaimed_timber', condition: 'recovered', suitable_for: ['furniture'], quantity_available: 20 })],
    })
    const rejected = byRoute(matchRequest(furnitureRequest, [unconfirmed], today), 'recovered_production')
    expect(rejected.eligible).toBe(false)
    expect(rejected.exclusion_reasons).toContain('No compatible recovered material in stock')
  })

  it('rejects undersized capabilities, missing skills, incompatible stock and unconfirmed repairs', () => {
    const furnitureRequest: MatchRequest = {
      ...request,
      product_category: 'furniture',
      quantity: 1,
      dimensions: '100 x 60 x 75 cm',
      required_materials: ['timber'],
      required_specialties: ['upholstery'],
    }
    const capability = {
      product_category: 'furniture', service: 'production' as const, weekly_capacity_units: 5, min_lead_time_days: 2,
      material_per_unit: 10, material_unit: 'kg' as const, specialties: ['carpentry'],
      max_length_cm: 90, max_width_cm: 80, max_height_cm: 100,
    }
    const shopWithStock = shop({
      capabilities: [capability],
      materials: [mat({ material_type: 'new_timber', condition: 'new', suitable_for: ['furniture'], quantity_available: 20 })],
    })
    const rejected = byRoute(matchRequest(furnitureRequest, [shopWithStock], today), 'new_production')
    expect(rejected.exclusion_reasons).toContain('Furniture dimensions exceed this workshop capability')
    expect(rejected.exclusion_reasons).toContain('Workshop has not confirmed all required furniture skills')
    expect(parseFurnitureDimensionsCm('100 x 60 x 75')).toBeNull()
    expect(parseFurnitureDimensionsCm('1 m × 60 cm × 750 mm')).toEqual([100, 60, 75])
    expect(isWoodMaterial({ material_type: 'reclaimed_wood_boards', name: 'Board offcuts' })).toBe(true)

    const repairShop = shop({ capabilities: [{ ...capability, service: 'repair', material_per_unit: null, material_unit: null }] })
    const repair = byRoute(matchRequest({ ...furnitureRequest, request_type: 'repair', existing_item_available: false }, [repairShop], today), 'repair')
    expect(repair.eligible).toBe(false)
    expect(repair.exclusion_reasons).toContain('Confirm an existing item is available before matching a repair')

    const confirmedRepairShop = shop({
      capabilities: [{
        ...capability, service: 'repair', material_per_unit: null, material_unit: null,
        specialties: ['upholstery'], max_length_cm: 120,
      }],
    })
    expect(byRoute(matchRequest({ ...furnitureRequest, request_type: 'repair', existing_item_available: true }, [confirmedRepairShop], today), 'repair').eligible).toBe(true)

    const wrongStock = shop({
      capabilities: [{ ...capability, max_length_cm: 120, specialties: ['upholstery'] }],
      materials: [mat({ material_type: 'cotton_canvas', condition: 'new', suitable_for: ['furniture'], quantity_available: 20 })],
    })
    expect(byRoute(matchRequest(furnitureRequest, [wrongStock], today), 'new_production').exclusion_reasons)
      .toContain('Not enough unreserved compatible material for the 10 kg needed')
    expect(byRoute(matchRequest({
      ...furnitureRequest,
      required_materials: ['timber', 'upholstery fabric'],
    }, [wrongStock], today), 'new_production').exclusion_reasons)
      .toContain('Material quantities for different furniture material types are not declared separately')
  })
})
