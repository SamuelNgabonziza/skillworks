import { describe, expect, it } from 'vitest'
import { admin } from './helpers.ts'
import { bagWorkshop, matchEligible, openBagRequest, quotationArgs } from './fixtures.ts'

const stock = async (id: string) => (await admin.from('materials').select('quantity_available, quantity_reserved').eq('id', id).single()).data!

async function circularOrder() {
  const shop = await bagWorkshop()
  const { customer, request } = await openBagRequest()
  await matchEligible(request.id, shop.workshop.id)
  const quote = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, {
    p_materials: [{ material_id: shop.recovered.id, quantity: 3 }, { material_id: shop.fresh.id, quantity: 1 }],
  }))
  expect(quote.error).toBeNull()
  return { shop, customer, request, quote: quote.data! }
}

describe('inventory guards', () => {
  it('blocks deleting or re-identifying quoted or reserved stock but allows other edits', async () => {
    const { shop, customer, quote } = await circularOrder()
    const del = await shop.artisan.client.from('materials').delete().eq('id', shop.recovered.id)
    expect(del.error?.message).toMatch(/cannot be removed/)
    const unit = await shop.artisan.client.from('materials').update({ unit: 'm' }).eq('id', shop.recovered.id)
    expect(unit.error?.message).toMatch(/cannot change/)
    const rename = await shop.artisan.client.from('materials').update({ name: 'Navy canvas offcuts' }).eq('id', shop.recovered.id)
    expect(rename.error).toBeNull()

    expect((await customer.client.rpc('accept_quotation', { p_quotation_id: quote.id })).error).toBeNull()
    expect((await shop.artisan.client.from('materials').delete().eq('id', shop.fresh.id)).error?.message).toMatch(/cannot be removed/)
    expect((await stock(shop.fresh.id)).quantity_reserved).toBe(1)
  })

  it('allows removing stock no live quotation or order uses', async () => {
    const shop = await bagWorkshop()
    const del = await shop.artisan.client.from('materials').delete().eq('id', shop.fresh.id).select()
    expect(del.error).toBeNull()
    expect(del.data).toHaveLength(1)
  })
})

describe('order cancellation and repairs', () => {
  it('lets the customer cancel an accepted order before work starts, releasing stock', async () => {
    const { shop, customer, request, quote } = await circularOrder()
    const order = await customer.client.rpc('accept_quotation', { p_quotation_id: quote.id })
    expect((await shop.artisan.client.rpc('respond_to_order', { p_order_id: order.data!.id, p_accept: true })).error).toBeNull()
    const cancelled = await customer.client.rpc('cancel_order', { p_order_id: order.data!.id })
    expect(cancelled.error).toBeNull()
    expect(cancelled.data!.status).toBe('cancelled')
    expect(await stock(shop.recovered.id)).toEqual({ quantity_available: 10, quantity_reserved: 0 })
    expect((await admin.from('requests').select('status').eq('id', request.id).single()).data!.status).toBe('open')
  })

  it('rejects cancellation once work has started', async () => {
    const { shop, customer, quote } = await circularOrder()
    const order = await customer.client.rpc('accept_quotation', { p_quotation_id: quote.id })
    await shop.artisan.client.rpc('respond_to_order', { p_order_id: order.data!.id, p_accept: true })
    await shop.artisan.client.rpc('start_order', { p_order_id: order.data!.id })
    expect((await customer.client.rpc('cancel_order', { p_order_id: order.data!.id })).error?.message).toMatch(/Invalid order transition/)
  })

  it('completes a repair that used no material', async () => {
    const shop = await bagWorkshop()
    await shop.artisan.client.from('workshop_capabilities').insert({
      workshop_id: shop.workshop.id, product_category: 'bags', service: 'repair', weekly_capacity_units: 20, min_lead_time_days: 1,
    })
    const { customer, request } = await openBagRequest({ request_type: 'repair', quantity: 1, required_materials: [] })
    await admin.from('request_matches').insert({ request_id: request.id, workshop_id: shop.workshop.id, route: 'repair', eligible: true, score: 0.9, engine_version: 'test' })
    const quote = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, {
      p_route: 'repair', p_total_price_ugx: 20000, p_baseline_new_material_qty: null, p_baseline_unit: null, p_method: 'Re-stitch the strap.',
    }))
    expect(quote.error).toBeNull()
    const order = await customer.client.rpc('accept_quotation', { p_quotation_id: quote.data!.id })
    const id = order.data!.id
    await shop.artisan.client.rpc('respond_to_order', { p_order_id: id, p_accept: true })
    await shop.artisan.client.rpc('start_order', { p_order_id: id })
    expect((await shop.artisan.client.rpc('mark_order_ready', { p_order_id: id })).error).toBeNull()
    const impact = await customer.client.rpc('confirm_order_completion', { p_order_id: id })
    expect(impact.error).toBeNull()
    expect(impact.data).toMatchObject({ route: 'repair', order_value_ugx: 20000, commission_ugx: 1000, recovered_material_qty: 0, actual_new_material_qty: 0 })
  })
})

describe('repairs that reserved stock', () => {
  it('still require measured usage before they are ready', async () => {
    const shop = await bagWorkshop()
    await shop.artisan.client.from('workshop_capabilities').insert({
      workshop_id: shop.workshop.id, product_category: 'bags', service: 'repair', weekly_capacity_units: 20, min_lead_time_days: 1,
    })
    const { customer, request } = await openBagRequest({ request_type: 'repair', quantity: 1 })
    await admin.from('request_matches').insert({ request_id: request.id, workshop_id: shop.workshop.id, route: 'repair', eligible: true, score: 0.9, engine_version: 'test' })
    const quote = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, {
      p_route: 'repair', p_total_price_ugx: 20000, p_baseline_new_material_qty: null, p_baseline_unit: null, p_method: 'Patch with recovered canvas.',
      p_materials: [{ material_id: shop.recovered.id, quantity: 0.5 }],
    }))
    expect(quote.error).toBeNull()
    const id = (await customer.client.rpc('accept_quotation', { p_quotation_id: quote.data!.id })).data!.id
    await shop.artisan.client.rpc('respond_to_order', { p_order_id: id, p_accept: true })
    await shop.artisan.client.rpc('start_order', { p_order_id: id })
    expect((await shop.artisan.client.rpc('mark_order_ready', { p_order_id: id })).error?.message).toMatch(/Record the materials/)
    expect((await shop.artisan.client.rpc('record_material_usage', { p_order_id: id, p_items: [{ material_id: shop.recovered.id, quantity_used: 0.5 }] })).error).toBeNull()
    expect((await shop.artisan.client.rpc('mark_order_ready', { p_order_id: id })).error).toBeNull()
  })
})

describe('request edits', () => {
  it('discards preliminary matches when an open request changes, so stale workshops cannot quote', async () => {
    const shop = await bagWorkshop()
    const { customer, request } = await openBagRequest()
    await matchEligible(request.id, shop.workshop.id)
    const edit = await customer.client.from('requests').update({ product_category: 'clothing' }).eq('id', request.id)
    expect(edit.error).toBeNull()
    expect((await admin.from('request_matches').select('id').eq('request_id', request.id)).data).toHaveLength(0)
    const quote = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, { p_materials: [{ material_id: shop.recovered.id, quantity: 3 }] }))
    expect(quote.error).not.toBeNull()
  })
})

describe('expired quotations', () => {
  it('stop protecting the stock they offered', async () => {
    const { shop, quote } = await circularOrder()
    expect((await admin.from('quotations').update({ valid_until: '2020-01-01' }).eq('id', quote.id)).error).toBeNull()
    const del = await shop.artisan.client.from('materials').delete().eq('id', shop.recovered.id).select()
    expect(del.error).toBeNull()
    expect(del.data).toHaveLength(1)
  })
})

describe('usage cap and per-unit impact', () => {
  async function startedOrder() {
    const { shop, customer, quote } = await circularOrder()
    const id = (await customer.client.rpc('accept_quotation', { p_quotation_id: quote.id })).data!.id
    await shop.artisan.client.rpc('respond_to_order', { p_order_id: id, p_accept: true })
    await shop.artisan.client.rpc('start_order', { p_order_id: id })
    return { shop, customer, id }
  }

  it('rejects inventory use above the quantity reserved for the order', async () => {
    const { shop, id } = await startedOrder()
    const over = await shop.artisan.client.rpc('record_material_usage', { p_order_id: id, p_items: [{ material_id: shop.recovered.id, quantity_used: 3.5 }] })
    expect(over.error?.message).toMatch(/exceeds the 3 kg reserved for this order/)
    const unreserved = await shop.artisan.client.from('materials').insert({ workshop_id: shop.workshop.id, name: 'Spare canvas', material_type: 'cotton_canvas', condition: 'recovered', unit: 'kg', quantity_available: 5, quality_grade: 'A', suitable_for: ['bags'] }).select().single()
    const notQuoted = await shop.artisan.client.rpc('record_material_usage', { p_order_id: id, p_items: [{ material_id: unreserved.data!.id, quantity_used: 1 }] })
    expect(notQuoted.error?.message).toMatch(/exceeds the 0 kg reserved/)
    const exact = await shop.artisan.client.rpc('record_material_usage', { p_order_id: id, p_items: [{ material_id: shop.recovered.id, quantity_used: 3 }, { material_id: shop.fresh.id, quantity_used: 0.5 }] })
    expect(exact.error).toBeNull()
  })

  it('keeps material measured in other units separate in the impact record', async () => {
    const { shop, customer, id } = await startedOrder()
    const usage = await shop.artisan.client.rpc('record_material_usage', { p_order_id: id, p_items: [
      { material_id: shop.recovered.id, quantity_used: 3 }, { material_id: shop.fresh.id, quantity_used: 1 },
      { material_type: 'zip', condition: 'new', unit: 'pieces', quantity_used: 20 },
    ] })
    expect(usage.error).toBeNull()
    await shop.artisan.client.rpc('mark_order_ready', { p_order_id: id })
    const impact = await customer.client.rpc('confirm_order_completion', { p_order_id: id })
    expect(impact.error).toBeNull()
    expect(impact.data).toMatchObject({ unit: 'kg', recovered_material_qty: 3, actual_new_material_qty: 1, new_material_reduction_pct: 75 })
    expect(impact.data!.other_units).toEqual([{ unit: 'pieces', recovered_qty: 0, new_qty: 20 }])
  })
})
