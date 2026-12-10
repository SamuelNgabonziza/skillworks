import { describe, expect, it } from 'vitest'
import { admin, newUser } from './helpers.ts'
import { bagWorkshop, inDays, matchEligible, openBagRequest, quotationArgs } from './fixtures.ts'

async function quotedRequest() {
  const shop = await bagWorkshop()
  const { customer, request } = await openBagRequest()
  await matchEligible(request.id, shop.workshop.id)
  const conventional = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, {
    p_route: 'new_production', p_total_price_ugx: 280000, p_baseline_new_material_qty: null, p_baseline_unit: null,
    p_method: 'Cut and sew bags from new canvas.', p_materials: [{ material_id: shop.fresh.id, quantity: 4 }],
  }))
  expect(conventional.error).toBeNull()
  const circular = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, {
    p_materials: [{ material_id: shop.recovered.id, quantity: 3 }, { material_id: shop.fresh.id, quantity: 1 }],
  }))
  expect(circular.error).toBeNull()
  return { shop, customer, request, conventional: conventional.data!, circular: circular.data! }
}

const stock = async (id: string) => (await admin.from('materials').select('quantity_available, quantity_reserved').eq('id', id).single()).data!

describe('core circular transaction', () => {
  it('runs request → quotations → order → fulfilment → completion with correct outcomes', async () => {
    const { shop, customer, request, conventional, circular } = await quotedRequest()

    const visible = await customer.client.from('quotations').select('id, route, total_price_ugx').eq('request_id', request.id)
    expect(visible.data).toHaveLength(2)

    const order = await customer.client.rpc('accept_quotation', { p_quotation_id: circular.id })
    expect(order.error).toBeNull()
    const orderId = order.data!.id
    expect(order.data!.status).toBe('pending_acceptance')
    expect(Number(order.data!.commission_rate)).toBe(0.05)
    expect(await stock(shop.recovered.id)).toEqual({ quantity_available: 10, quantity_reserved: 3 })
    expect(await stock(shop.fresh.id)).toEqual({ quantity_available: 10, quantity_reserved: 1 })

    // Invalid transitions are rejected.
    expect((await shop.artisan.client.rpc('mark_order_ready', { p_order_id: orderId })).error?.message).toMatch(/Invalid order transition/)
    expect((await customer.client.rpc('confirm_order_completion', { p_order_id: orderId })).error?.message).toMatch(/Invalid order transition/)
    // Customers cannot perform artisan actions and vice versa.
    expect((await customer.client.rpc('respond_to_order', { p_order_id: orderId, p_accept: true })).error).not.toBeNull()

    expect((await shop.artisan.client.rpc('respond_to_order', { p_order_id: orderId, p_accept: true })).error).toBeNull()
    expect((await shop.artisan.client.rpc('respond_to_order', { p_order_id: orderId, p_accept: true })).error?.message).toMatch(/Invalid order transition/)
    expect((await shop.artisan.client.rpc('start_order', { p_order_id: orderId })).error).toBeNull()
    expect((await shop.artisan.client.rpc('mark_order_ready', { p_order_id: orderId })).error?.message).toMatch(/Record the materials/)
    const overReserved = await shop.artisan.client.rpc('record_material_usage', {
      p_order_id: orderId,
      p_items: [
        { material_id: shop.recovered.id, quantity_used: 2 },
        { material_id: shop.recovered.id, quantity_used: 1.001 },
        { material_id: shop.fresh.id, quantity_used: 1 },
      ],
    })
    expect(overReserved.error?.message).toMatch(/reserved for this order/)
    expect((await admin.from('material_usage').select('id').eq('order_id', orderId)).data).toHaveLength(0)
    const usage = await shop.artisan.client.rpc('record_material_usage', {
      p_order_id: orderId,
      p_items: [{ material_id: shop.recovered.id, quantity_used: 3 }, { material_id: shop.fresh.id, quantity_used: 1 }],
    })
    expect(usage.error).toBeNull()
    const duplicateUsage = await shop.artisan.client.rpc('record_material_usage', {
      p_order_id: orderId,
      p_items: [{ material_id: shop.recovered.id, quantity_used: 3 }, { material_id: shop.fresh.id, quantity_used: 1 }],
    })
    expect(duplicateUsage.error).toBeNull()
    expect((await admin.from('material_usage').select('id').eq('order_id', orderId)).data).toHaveLength(2)
    expect((await shop.artisan.client.rpc('mark_order_ready', { p_order_id: orderId })).error).toBeNull()
    expect((await shop.artisan.client.rpc('confirm_order_completion', { p_order_id: orderId })).error).not.toBeNull()

    const impact = await customer.client.rpc('confirm_order_completion', { p_order_id: orderId })
    expect(impact.error).toBeNull()
    expect(impact.data).toMatchObject({
      order_value_ugx: 240000, commission_ugx: 12000, artisan_proceeds_ugx: 228000,
      comparable_conventional_price_ugx: 280000, customer_savings_ugx: 40000, unit: 'kg',
      route: 'recovered_production', provenance: 'measured', product_category: 'bags',
    })
    expect(Number(impact.data!.baseline_new_material_qty)).toBe(4)
    expect(Number(impact.data!.actual_new_material_qty)).toBe(1)
    expect(Number(impact.data!.recovered_material_qty)).toBe(3)
    expect(Number(impact.data!.new_material_reduction_qty)).toBe(3)
    expect(Number(impact.data!.new_material_reduction_pct)).toBe(75)
    expect(impact.data!.material_breakdown).toEqual(expect.arrayContaining([
      { material_type: 'cotton_canvas', unit: 'kg', new_qty: 1, recovered_qty: 3, baseline_new_qty: 4, reduction_qty: 3, reduction_pct: 75 },
    ]))

    expect(await stock(shop.recovered.id)).toEqual({ quantity_available: 7, quantity_reserved: 0 })
    expect(await stock(shop.fresh.id)).toEqual({ quantity_available: 9, quantity_reserved: 0 })
    const after = await customer.client.from('requests').select('status').eq('id', request.id).single()
    expect(after.data!.status).toBe('completed')
    const conv = await admin.from('quotations').select('status').eq('id', conventional.id).single()
    expect(conv.data!.status).toBe('rejected')
    const events = await shop.artisan.client.from('order_events').select('to_status').eq('order_id', orderId).order('created_at')
    expect(events.data!.map((e) => e.to_status)).toEqual(['pending_acceptance', 'accepted', 'in_progress', 'ready_for_confirmation', 'completed'])

    // Completion cannot be recorded twice.
    expect((await customer.client.rpc('confirm_order_completion', { p_order_id: orderId })).error).not.toBeNull()
    const records = await admin.from('impact_records').select('id').eq('order_id', orderId)
    expect(records.data).toHaveLength(1)
  })

  it('creates exactly one order when quotations are accepted concurrently', async () => {
    const { customer, request, conventional, circular } = await quotedRequest()
    const results = await Promise.all([
      customer.client.rpc('accept_quotation', { p_quotation_id: circular.id }),
      customer.client.rpc('accept_quotation', { p_quotation_id: conventional.id }),
      customer.client.rpc('accept_quotation', { p_quotation_id: circular.id }),
    ])
    expect(results.filter((r) => !r.error)).toHaveLength(1)
    const orders = await admin.from('orders').select('id').eq('request_id', request.id)
    expect(orders.data).toHaveLength(1)
  })

  it('releases reservations and reopens the request when the artisan rejects', async () => {
    const { shop, customer, request, circular, conventional } = await quotedRequest()
    const order = await customer.client.rpc('accept_quotation', { p_quotation_id: circular.id })
    expect((await shop.artisan.client.rpc('respond_to_order', { p_order_id: order.data!.id, p_accept: false, p_note: 'Machine down' })).error).toBeNull()
    expect(await stock(shop.recovered.id)).toEqual({ quantity_available: 10, quantity_reserved: 0 })
    const req = await customer.client.from('requests').select('status').eq('id', request.id).single()
    expect(req.data!.status).toBe('open')
    const again = await customer.client.rpc('accept_quotation', { p_quotation_id: conventional.id })
    expect(again.error).toBeNull()
  })

  it('blocks outsiders from accepting, viewing or acting on orders', async () => {
    const { shop, circular, customer } = await quotedRequest()
    const stranger = await newUser('customer')
    expect((await stranger.client.rpc('accept_quotation', { p_quotation_id: circular.id })).error).not.toBeNull()
    const order = await customer.client.rpc('accept_quotation', { p_quotation_id: circular.id })
    const otherArtisan = await newUser('artisan')
    expect((await otherArtisan.client.rpc('respond_to_order', { p_order_id: order.data!.id, p_accept: true })).error).not.toBeNull()
    expect((await stranger.client.from('orders').select('id').eq('id', order.data!.id)).data).toEqual([])
    expect((await stranger.client.from('quotations').select('id').eq('id', circular.id)).data).toEqual([])
    expect((await stranger.client.rpc('cancel_order', { p_order_id: order.data!.id })).error).not.toBeNull()
    expect(shop).toBeTruthy()
  })
})

describe('mixed-unit impact totals', () => {
  it('stores material use and comparable reductions separately for each unit', async () => {
    const shop = await bagWorkshop()
    const buttons = await shop.artisan.client.from('materials').insert({
      workshop_id: shop.workshop.id,
      name: 'Button stock',
      material_type: 'buttons',
      condition: 'new',
      unit: 'pieces',
      quantity_available: 20,
      quality_grade: 'A',
      suitable_for: ['bags'],
    }).select().single()
    expect(buttons.error).toBeNull()

    const { customer, request } = await openBagRequest()
    await matchEligible(request.id, shop.workshop.id)
    const quote = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, {
      p_materials: [
        { material_id: shop.recovered.id, quantity: 3 },
        { material_id: shop.fresh.id, quantity: 1 },
        { material_id: buttons.data!.id, quantity: 2 },
      ],
    }))
    expect(quote.error).toBeNull()
    const order = await customer.client.rpc('accept_quotation', { p_quotation_id: quote.data!.id })
    expect(order.error).toBeNull()
    const orderId = order.data!.id
    await shop.artisan.client.rpc('respond_to_order', { p_order_id: orderId, p_accept: true })
    await shop.artisan.client.rpc('start_order', { p_order_id: orderId })
    const usage = await shop.artisan.client.rpc('record_material_usage', {
      p_order_id: orderId,
      p_items: [
        { material_id: shop.recovered.id, quantity_used: 3 },
        { material_id: shop.fresh.id, quantity_used: 1 },
        { material_id: buttons.data!.id, quantity_used: 2 },
      ],
    })
    expect(usage.error).toBeNull()
    expect((await shop.artisan.client.rpc('mark_order_ready', { p_order_id: orderId })).error).toBeNull()

    const impact = await customer.client.rpc('confirm_order_completion', { p_order_id: orderId })
    expect(impact.error).toBeNull()
    expect(impact.data!.material_totals).toEqual([
      { unit: 'kg', new_qty: 1, recovered_qty: 3, baseline_new_qty: 4, reduction_qty: 3, reduction_pct: 75 },
      { unit: 'pieces', new_qty: 2, recovered_qty: 0, baseline_new_qty: null, reduction_qty: null, reduction_pct: null },
    ])
    expect(impact.data!.material_breakdown).toEqual(expect.arrayContaining([
      { material_type: 'cotton_canvas', unit: 'kg', new_qty: 1, recovered_qty: 3, baseline_new_qty: 4, reduction_qty: 3, reduction_pct: 75 },
      { material_type: 'buttons', unit: 'pieces', new_qty: 2, recovered_qty: 0, baseline_new_qty: null, reduction_qty: null, reduction_pct: null },
    ]))
  })

  it('withholds a unit-level reduction when one material type has no matching baseline', async () => {
    const shop = await bagWorkshop()
    const thread = await shop.artisan.client.from('materials').insert({
      workshop_id: shop.workshop.id,
      name: 'Cotton thread',
      material_type: 'cotton_thread',
      condition: 'new',
      unit: 'kg',
      quantity_available: 20,
      quality_grade: 'A',
      suitable_for: ['bags'],
    }).select().single()
    expect(thread.error).toBeNull()

    const { customer, request } = await openBagRequest()
    await matchEligible(request.id, shop.workshop.id)
    const conventional = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, {
      p_route: 'new_production',
      p_baseline_new_material_qty: null,
      p_baseline_unit: null,
      p_materials: [{ material_id: shop.fresh.id, quantity: 4 }],
    }))
    expect(conventional.error).toBeNull()
    const circular = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, {
      p_materials: [
        { material_id: shop.recovered.id, quantity: 3 },
        { material_id: shop.fresh.id, quantity: 1 },
        { material_id: thread.data!.id, quantity: 1 },
      ],
    }))
    expect(circular.error).toBeNull()

    const order = await customer.client.rpc('accept_quotation', { p_quotation_id: circular.data!.id })
    expect(order.error).toBeNull()
    const orderId = order.data!.id
    await shop.artisan.client.rpc('respond_to_order', { p_order_id: orderId, p_accept: true })
    await shop.artisan.client.rpc('start_order', { p_order_id: orderId })
    const usage = await shop.artisan.client.rpc('record_material_usage', {
      p_order_id: orderId,
      p_items: [
        { material_id: shop.recovered.id, quantity_used: 3 },
        { material_id: shop.fresh.id, quantity_used: 1 },
        { material_id: thread.data!.id, quantity_used: 1 },
      ],
    })
    expect(usage.error).toBeNull()
    expect((await shop.artisan.client.rpc('mark_order_ready', { p_order_id: orderId })).error).toBeNull()

    const impact = await customer.client.rpc('confirm_order_completion', { p_order_id: orderId })
    expect(impact.error).toBeNull()
    expect(impact.data!.material_breakdown).toEqual(expect.arrayContaining([
      { material_type: 'cotton_canvas', unit: 'kg', new_qty: 1, recovered_qty: 3, baseline_new_qty: 4, reduction_qty: 3, reduction_pct: 75 },
      { material_type: 'cotton_thread', unit: 'kg', new_qty: 1, recovered_qty: 0, baseline_new_qty: null, reduction_qty: null, reduction_pct: null },
    ]))
    expect(impact.data!.material_totals).toEqual([
      { unit: 'kg', new_qty: 2, recovered_qty: 3, baseline_new_qty: null, reduction_qty: null, reduction_pct: null },
    ])
    expect(impact.data!.new_material_reduction_pct).toBeNull()
  })
})

describe('quotation validation', () => {
  it('replaces a repeated route quotation without leaving multiple active submissions', async () => {
    const shop = await bagWorkshop()
    const { request } = await openBagRequest()
    await matchEligible(request.id, shop.workshop.id)
    const args = quotationArgs(request.id, { p_materials: [{ material_id: shop.recovered.id, quantity: 3 }] })
    const first = await shop.artisan.client.rpc('submit_quotation', args)
    const second = await shop.artisan.client.rpc('submit_quotation', args)
    expect(first.error).toBeNull()
    expect(second.error).toBeNull()
    expect(second.data!.id).not.toBe(first.data!.id)

    const active = await admin.from('quotations').select('id').eq('request_id', request.id).eq('workshop_id', shop.workshop.id)
      .eq('route', 'recovered_production').eq('status', 'submitted')
    expect(active.data).toHaveLength(1)
    expect(active.data![0].id).toBe(second.data!.id)
    expect((await admin.from('quotations').select('status').eq('id', first.data!.id).single()).data!.status).toBe('withdrawn')
  })

  it('rejects insufficient inventory, incompatible routes, budget breaches and unmatched workshops', async () => {
    const shop = await bagWorkshop()
    const { request } = await openBagRequest({ budget_ugx: 250000, budget_is_mandatory: true })

    const unmatched = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, { p_materials: [{ material_id: shop.recovered.id, quantity: 3 }] }))
    expect(unmatched.error).not.toBeNull()
    await matchEligible(request.id, shop.workshop.id)

    const tooMuch = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, { p_materials: [{ material_id: shop.recovered.id, quantity: 11 }] }))
    expect(tooMuch.error?.message).toMatch(/unreserved/)
    const overBudget = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, { p_total_price_ugx: 280000, p_materials: [{ material_id: shop.recovered.id, quantity: 3 }] }))
    expect(overBudget.error?.message).toMatch(/mandatory budget/)
    const noRecovered = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, { p_materials: [{ material_id: shop.fresh.id, quantity: 4 }] }))
    expect(noRecovered.error?.message).toMatch(/at least one recovered/)
    const repairRoute = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, { p_route: 'repair' }))
    expect(repairRoute.error).not.toBeNull()
    const late = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, { p_expected_completion_date: inDays(-1), p_materials: [{ material_id: shop.recovered.id, quantity: 3 }] }))
    expect(late.error).not.toBeNull()

    const ok = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, { p_materials: [{ material_id: shop.recovered.id, quantity: 3 }, { material_type: 'cotton_canvas', unit: 'kg', quantity: 1 }] }))
    expect(ok.error).toBeNull()
  })

  it('rejects confirmation of incomplete requests', async () => {
    const customer = await newUser('customer')
    const req = await customer.client.from('requests').insert({ customer_id: customer.user.id, title: 'Repair', raw_description: 'Please fix my bag strap.' }).select().single()
    const res = await customer.client.rpc('confirm_request', { p_request_id: req.data!.id })
    expect(res.error?.message).toMatch(/product category/)
  })

  it('requires customer confirmation that an existing furniture item is available for repair', async () => {
    const customer = await newUser('customer')
    const request = await customer.client.from('requests').insert({
      customer_id: customer.user.id,
      title: 'Restore a wooden chair',
      raw_description: 'Repair a damaged wooden chair.',
      request_type: 'repair',
      product_category: 'furniture',
      product: 'Wooden chair',
      quantity: 1,
      dimensions: '45 x 45 x 90 cm',
      existing_item_available: false,
      required_specialties: ['furniture_restoration'],
    }).select().single()
    expect(request.error).toBeNull()

    const unconfirmed = await customer.client.rpc('confirm_request', { p_request_id: request.data!.id })
    expect(unconfirmed.error?.message).toMatch(/existing item is available/)

    const saved = await customer.client.from('requests').update({ existing_item_available: true }).eq('id', request.data!.id)
    expect(saved.error).toBeNull()
    const confirmed = await customer.client.rpc('confirm_request', { p_request_id: request.data!.id })
    expect(confirmed.error).toBeNull()
    expect(confirmed.data).toMatchObject({
      product_category: 'furniture',
      existing_item_available: true,
      required_specialties: ['furniture_restoration'],
    })
  })

  it('stores declared furniture capability dimensions and structural suitability', async () => {
    const shop = await bagWorkshop()
    const incompleteCapability = await shop.artisan.client.from('workshop_capabilities').insert({
      workshop_id: shop.workshop.id,
      product_category: 'furniture',
      service: 'production',
      weekly_capacity_units: 4,
      min_lead_time_days: 5,
      max_length_cm: 120,
    })
    expect(incompleteCapability.error).not.toBeNull()

    const capability = await shop.artisan.client.from('workshop_capabilities').insert({
      workshop_id: shop.workshop.id,
      product_category: 'furniture',
      service: 'production',
      weekly_capacity_units: 4,
      min_lead_time_days: 5,
      material_per_unit: 20,
      material_unit: 'kg',
      specialties: ['carpentry', 'woodworking'],
      max_length_cm: 120,
      max_width_cm: 80,
      max_height_cm: 100,
    }).select().single()
    expect(capability.error).toBeNull()

    const wood = await shop.artisan.client.from('materials').insert({
      workshop_id: shop.workshop.id,
      name: 'Reclaimed timber boards',
      material_type: 'reclaimed_timber',
      condition: 'recovered',
      unit: 'kg',
      quantity_available: 20,
      quality_grade: 'A',
      suitable_for: ['furniture'],
      structural_suitable: true,
    }).select().single()
    expect(wood.error).toBeNull()
    expect(wood.data).toMatchObject({ suitable_for: ['furniture'], structural_suitable: true })
  })
})
