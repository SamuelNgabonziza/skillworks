import { describe, expect, it } from 'vitest'
import { admin, newUser } from './helpers.ts'
import { inDays, quotationArgs } from './fixtures.ts'

const stock = async (id: string) => (await admin.from('materials').select('quantity_available, quantity_reserved').eq('id', id).single()).data!

/** Carpentry workshop with structural reclaimed timber, non-structural reclaimed timber, new timber and recovered upholstery fabric. */
async function furnitureWorkshop(limits = { max_length_cm: 200, max_width_cm: 100, max_height_cm: 120 }) {
  const artisan = await newUser('artisan')
  const ws = await artisan.client.from('workshops').insert({ owner_id: artisan.user.id, name: 'Kampala Timber Works', location_district: 'Kampala' }).select().single()
  expect(ws.error).toBeNull()
  const caps = await artisan.client.from('workshop_capabilities').insert([
    { workshop_id: ws.data!.id, product_category: 'furniture', service: 'production', weekly_capacity_units: 2, min_lead_time_days: 5,
      material_per_unit: 20, material_unit: 'kg', specialties: ['carpentry', 'woodworking'], ...limits },
    { workshop_id: ws.data!.id, product_category: 'furniture', service: 'repair', weekly_capacity_units: 4, min_lead_time_days: 2,
      specialties: ['furniture_restoration', 'upholstery'], ...limits },
  ])
  expect(caps.error).toBeNull()
  const mats = await artisan.client.from('materials').insert([
    { workshop_id: ws.data!.id, name: 'Reclaimed mahogany boards', material_type: 'hardwood_timber', condition: 'recovered', unit: 'kg',
      quantity_available: 30, quality_grade: 'A', suitable_for: ['furniture'], structural_suitable: true },
    { workshop_id: ws.data!.id, name: 'Reclaimed pallet boards', material_type: 'hardwood_timber', condition: 'recovered', unit: 'kg',
      quantity_available: 100, quality_grade: 'A', suitable_for: ['furniture'], structural_suitable: false },
    { workshop_id: ws.data!.id, name: 'New mahogany timber', material_type: 'hardwood_timber', condition: 'new', unit: 'kg',
      quantity_available: 50, quality_grade: 'A', suitable_for: ['furniture'], structural_suitable: true },
    { workshop_id: ws.data!.id, name: 'Recovered upholstery fabric', material_type: 'upholstery_fabric', condition: 'recovered', unit: 'm',
      quantity_available: 6, quality_grade: 'A', suitable_for: ['furniture'], structural_suitable: false },
  ]).select()
  expect(mats.error).toBeNull()
  const byName = (name: string) => mats.data!.find((m) => m.name === name)!
  return {
    artisan, workshop: ws.data!,
    structural: byName('Reclaimed mahogany boards'), pallet: byName('Reclaimed pallet boards'),
    fresh: byName('New mahogany timber'), fabric: byName('Recovered upholstery fabric'),
  }
}

async function openFurnitureRequest(fields: Record<string, unknown>) {
  const customer = await newUser('customer')
  const req = await customer.client.from('requests').insert({
    customer_id: customer.user.id, title: 'Furniture request', raw_description: 'Furniture work for an integration test.',
    product_category: 'furniture', quantity: 1, deadline: inDays(40),
    location_district: 'Kampala', material_preference: 'prefer_recovered', ...fields,
  }).select().single()
  expect(req.error).toBeNull()
  const confirmed = await customer.client.rpc('confirm_request', { p_request_id: req.data!.id })
  expect(confirmed.error).toBeNull()
  return { customer, request: confirmed.data! }
}

describe('furniture: reclaimed timber dining table', () => {
  it('matches, quotes, reserves, records measured use and reports comparable kg impact', async () => {
    const shop = await furnitureWorkshop()
    const small = await furnitureWorkshop({ max_length_cm: 100, max_width_cm: 60, max_height_cm: 80 })
    const { customer, request } = await openFurnitureRequest({
      title: 'Reclaimed timber dining table', raw_description: 'A dining table from reclaimed timber.',
      product: 'Dining table', dimensions: '180 x 90 x 75 cm', required_materials: ['hardwood timber'], required_specialties: ['carpentry'],
    })

    const match = await customer.client.functions.invoke('match-request', { body: { request_id: request.id } })
    expect(match.error).toBeNull()
    const { data: rows } = await admin.from('request_matches').select('*').eq('request_id', request.id)
    const circular = rows!.find((m) => m.workshop_id === shop.workshop.id && m.route === 'recovered_production')!
    expect(circular.eligible).toBe(true)
    const planned = circular.material_summary as { material_id: string; planned_qty: number }[]
    expect(planned).toEqual([expect.objectContaining({ material_id: shop.structural.id, planned_qty: 20 })])
    expect(planned.some((p) => p.material_id === shop.pallet.id)).toBe(false)
    const tooSmall = rows!.filter((m) => m.workshop_id === small.workshop.id)
    expect(tooSmall.every((m) => !m.eligible && m.exclusion_reasons.includes('Furniture dimensions exceed this workshop capability'))).toBe(true)

    // Non-structural reclaimed timber cannot be quoted for furniture, even directly through the RPC.
    const unsafe = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, {
      p_total_price_ugx: 900000, p_expected_completion_date: inDays(20), p_baseline_new_material_qty: 20,
      p_materials: [{ material_id: shop.pallet.id, quantity: 20 }],
    }))
    expect(unsafe.error?.message).toMatch(/not marked as structurally suitable/)

    const conventional = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, {
      p_route: 'new_production', p_total_price_ugx: 1100000, p_expected_completion_date: inDays(20),
      p_baseline_new_material_qty: null, p_baseline_unit: null, p_method: 'Build from new mahogany.',
      p_materials: [{ material_id: shop.fresh.id, quantity: 20 }],
    }))
    expect(conventional.error).toBeNull()
    const quote = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, {
      p_total_price_ugx: 900000, p_expected_completion_date: inDays(20), p_baseline_new_material_qty: 20,
      p_method: 'Plane and join reclaimed mahogany boards.', p_materials: [{ material_id: shop.structural.id, quantity: 20 }],
    }))
    expect(quote.error).toBeNull()

    // The provider cannot withdraw structural suitability while the timber is quoted.
    const revoke = await shop.artisan.client.from('materials').update({ structural_suitable: false }).eq('id', shop.structural.id)
    expect(revoke.error?.message).toMatch(/Structural suitability cannot be removed/)
    const order = await customer.client.rpc('accept_quotation', { p_quotation_id: quote.data!.id })
    expect(order.error).toBeNull()
    const id = order.data!.id
    expect(await stock(shop.structural.id)).toEqual({ quantity_available: 30, quantity_reserved: 20 })
    expect(await stock(shop.fresh.id)).toEqual({ quantity_available: 50, quantity_reserved: 0 })

    expect((await shop.artisan.client.rpc('respond_to_order', { p_order_id: id, p_accept: true })).error).toBeNull()
    expect((await shop.artisan.client.rpc('start_order', { p_order_id: id })).error).toBeNull()
    const over = await shop.artisan.client.rpc('record_material_usage', { p_order_id: id, p_items: [{ material_id: shop.structural.id, quantity_used: 21 }] })
    expect(over.error?.message).toMatch(/exceeds the 20(\.000)? kg reserved for this order/)
    const unreserved = await shop.artisan.client.rpc('record_material_usage', { p_order_id: id, p_items: [{ material_id: shop.fresh.id, quantity_used: 1 }] })
    expect(unreserved.error?.message).toMatch(/reserved for this order/)
    const usage = await shop.artisan.client.rpc('record_material_usage', {
      p_order_id: id,
      p_items: [
        { material_id: shop.structural.id, quantity_used: 18 },
        { material_type: 'hardwood_timber', condition: 'new', unit: 'kg', quantity_used: 2 },
      ],
    })
    expect(usage.error).toBeNull()
    expect((await shop.artisan.client.rpc('mark_order_ready', { p_order_id: id })).error).toBeNull()

    const impact = await customer.client.rpc('confirm_order_completion', { p_order_id: id })
    expect(impact.error).toBeNull()
    expect(impact.data).toMatchObject({
      product_category: 'furniture', route: 'recovered_production', unit: 'kg', provenance: 'measured',
      order_value_ugx: 900000, commission_ugx: 45000, artisan_proceeds_ugx: 855000,
      comparable_conventional_price_ugx: 1100000, customer_savings_ugx: 200000,
    })
    expect(Number(impact.data!.baseline_new_material_qty)).toBe(20)
    expect(Number(impact.data!.actual_new_material_qty)).toBe(2)
    expect(Number(impact.data!.recovered_material_qty)).toBe(18)
    expect(Number(impact.data!.new_material_reduction_pct)).toBe(90)
    expect(impact.data!.material_totals).toEqual([
      { unit: 'kg', new_qty: 2, recovered_qty: 18, baseline_new_qty: 20, reduction_qty: 18, reduction_pct: 90 },
    ])
    expect(await stock(shop.structural.id)).toEqual({ quantity_available: 12, quantity_reserved: 0 })
    expect(await stock(shop.fresh.id)).toEqual({ quantity_available: 50, quantity_reserved: 0 })
  })
})

describe('furniture: chair restoration', () => {
  it('requires skills and the existing item, and reports metres separately with no invented baseline', async () => {
    const shop = await furnitureWorkshop()
    const { customer, request } = await openFurnitureRequest({
      request_type: 'repair', title: 'Restore an armchair', raw_description: 'Re-upholster and refinish a wooden armchair.',
      product: 'Armchair', dimensions: '70 x 75 x 95 cm', existing_item_available: true,
      required_specialties: ['furniture_restoration', 'upholstery'], material_preference: 'no_preference',
    })
    const match = await customer.client.functions.invoke('match-request', { body: { request_id: request.id } })
    expect(match.error).toBeNull()
    const { data: rows } = await admin.from('request_matches').select('*').eq('request_id', request.id).eq('workshop_id', shop.workshop.id)
    expect(rows).toEqual([expect.objectContaining({ route: 'repair', eligible: true })])

    const quote = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, {
      p_route: 'repair', p_total_price_ugx: 150000, p_expected_completion_date: inDays(10),
      p_baseline_new_material_qty: null, p_baseline_unit: null, p_method: 'Re-upholster with recovered fabric and refinish.',
      p_materials: [{ material_id: shop.fabric.id, quantity: 2.5 }],
    }))
    expect(quote.error).toBeNull()
    const id = (await customer.client.rpc('accept_quotation', { p_quotation_id: quote.data!.id })).data!.id
    expect(await stock(shop.fabric.id)).toEqual({ quantity_available: 6, quantity_reserved: 2.5 })
    await shop.artisan.client.rpc('respond_to_order', { p_order_id: id, p_accept: true })
    await shop.artisan.client.rpc('start_order', { p_order_id: id })
    expect((await shop.artisan.client.rpc('record_material_usage', { p_order_id: id, p_items: [{ material_id: shop.fabric.id, quantity_used: 2.25 }] })).error).toBeNull()
    expect((await shop.artisan.client.rpc('mark_order_ready', { p_order_id: id })).error).toBeNull()
    const impact = await customer.client.rpc('confirm_order_completion', { p_order_id: id })
    expect(impact.error).toBeNull()
    expect(impact.data).toMatchObject({ product_category: 'furniture', route: 'repair', unit: 'm', order_value_ugx: 150000, commission_ugx: 7500 })
    expect(impact.data!.baseline_new_material_qty).toBeNull()
    expect(impact.data!.new_material_reduction_pct).toBeNull()
    expect(impact.data!.customer_savings_ugx).toBeNull()
    expect(impact.data!.material_totals).toEqual([
      { unit: 'm', new_qty: 0, recovered_qty: 2.25, baseline_new_qty: null, reduction_qty: null, reduction_pct: null },
    ])
    expect(await stock(shop.fabric.id)).toEqual({ quantity_available: 3.75, quantity_reserved: 0 })
  })

  it('excludes workshops without the required restoration skills', async () => {
    const shop = await furnitureWorkshop()
    const { customer, request } = await openFurnitureRequest({
      request_type: 'repair', title: 'Cane chair', raw_description: 'Re-weave a cane chair seat.', product: 'Chair',
      dimensions: '45 x 45 x 90 cm', existing_item_available: true, required_specialties: ['carpentry'], material_preference: 'no_preference',
    })
    expect((await customer.client.functions.invoke('match-request', { body: { request_id: request.id } })).error).toBeNull()
    const { data: rows } = await admin.from('request_matches').select('*').eq('request_id', request.id).eq('workshop_id', shop.workshop.id)
    expect(rows).toEqual([expect.objectContaining({ eligible: false, exclusion_reasons: expect.arrayContaining(['Workshop has not confirmed all required furniture skills']) })])
  })
})
