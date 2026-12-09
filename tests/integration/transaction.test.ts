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
    expect((await shop.artisan.client.rpc('start_order', { p_order_id: orderId })).error).toBeNull()
    expect((await shop.artisan.client.rpc('mark_order_ready', { p_order_id: orderId })).error?.message).toMatch(/Record the materials/)
    const usage = await shop.artisan.client.rpc('record_material_usage', {
      p_order_id: orderId,
      p_items: [{ material_id: shop.recovered.id, quantity_used: 3 }, { material_id: shop.fresh.id, quantity_used: 1 }],
    })
    expect(usage.error).toBeNull()
    expect((await shop.artisan.client.rpc('mark_order_ready', { p_order_id: orderId })).error).toBeNull()
    expect((await shop.artisan.client.rpc('confirm_order_completion', { p_order_id: orderId })).error).not.toBeNull()

    const impact = await customer.client.rpc('confirm_order_completion', { p_order_id: orderId })
    expect(impact.error).toBeNull()
    expect(impact.data).toMatchObject({
      order_value_ugx: 240000, commission_ugx: 12000, artisan_proceeds_ugx: 228000,
      comparable_conventional_price_ugx: 280000, customer_savings_ugx: 40000, unit: 'kg',
      route: 'recovered_production', provenance: 'measured',
    })
    expect(Number(impact.data!.baseline_new_material_qty)).toBe(4)
    expect(Number(impact.data!.actual_new_material_qty)).toBe(1)
    expect(Number(impact.data!.recovered_material_qty)).toBe(3)
    expect(Number(impact.data!.new_material_reduction_qty)).toBe(3)
    expect(Number(impact.data!.new_material_reduction_pct)).toBe(75)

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

describe('quotation validation', () => {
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
})
