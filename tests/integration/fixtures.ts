import { expect } from 'vitest'
import { admin, newUser } from './helpers.ts'
import type { Database } from '../../src/types/database.types.ts'

type SubmitArgs = Database['public']['Functions']['submit_quotation']['Args']

export const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)

/** Artisan with a bag workshop holding 10 kg recovered canvas and 10 kg new canvas. */
export async function bagWorkshop() {
  const artisan = await newUser('artisan')
  const ws = await artisan.client.from('workshops').insert({ owner_id: artisan.user.id, name: 'Kampala Bag Works', location_district: 'Kampala' }).select().single()
  expect(ws.error).toBeNull()
  const cap = await artisan.client.from('workshop_capabilities').insert({
    workshop_id: ws.data!.id, product_category: 'bags', service: 'production', weekly_capacity_units: 50,
    min_lead_time_days: 2, material_per_unit: 0.2, material_unit: 'kg',
  })
  expect(cap.error).toBeNull()
  const mats = await artisan.client.from('materials').insert([
    { workshop_id: ws.data!.id, name: 'Recovered canvas offcuts', material_type: 'cotton_canvas', condition: 'recovered', unit: 'kg', quantity_available: 10, quality_grade: 'A', suitable_for: ['bags'] },
    { workshop_id: ws.data!.id, name: 'New cotton canvas', material_type: 'cotton_canvas', condition: 'new', unit: 'kg', quantity_available: 10, quality_grade: 'A', suitable_for: ['bags'] },
  ]).select()
  expect(mats.error).toBeNull()
  const recovered = mats.data!.find((m) => m.condition === 'recovered')!
  const fresh = mats.data!.find((m) => m.condition === 'new')!
  return { artisan, workshop: ws.data!, recovered, fresh }
}

/** Customer with a confirmed (open) request for 20 bags. */
export async function openBagRequest(extra: Record<string, unknown> = {}) {
  const customer = await newUser('customer')
  const req = await customer.client.from('requests').insert({
    customer_id: customer.user.id, title: '20 branded reusable bags', raw_description: 'Twenty branded reusable tote bags for a conference.',
    product_category: 'bags', quantity: 20, required_materials: ['canvas'], material_preference: 'prefer_recovered', existing_item_available: extra.request_type === 'repair', ...extra,
  }).select().single()
  expect(req.error).toBeNull()
  const confirmed = await customer.client.rpc('confirm_request', { p_request_id: req.data!.id })
  expect(confirmed.error).toBeNull()
  return { customer, request: confirmed.data! }
}

/** Stands in for the matching engine: marks the workshop eligible on both production routes. */
export async function matchEligible(requestId: string, workshopId: string) {
  const { error } = await admin.from('request_matches').upsert(
    (['recovered_production', 'new_production'] as const).map((route) => ({
      request_id: requestId, workshop_id: workshopId, route, eligible: true, score: 0.8, engine_version: 'test',
    })),
    { onConflict: 'request_id,workshop_id,route' },
  )
  expect(error).toBeNull()
}

export function quotationArgs(requestId: string, overrides: Record<string, unknown> = {}): SubmitArgs {
  return {
    p_request_id: requestId,
    p_route: 'recovered_production' as const,
    p_total_price_ugx: 240000,
    p_expected_completion_date: inDays(10),
    p_valid_until: inDays(7),
    p_method: 'Cut and sew bags from recovered canvas, topped up with new canvas.',
    p_assumptions: '',
    p_baseline_new_material_qty: 4,
    p_baseline_unit: 'kg' as const,
    p_materials: [],
    ...overrides,
  } as SubmitArgs
}
