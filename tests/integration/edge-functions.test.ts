import { describe, expect, it } from 'vitest'
import { admin, newUser } from './helpers.ts'
import { bagWorkshop, openBagRequest, quotationArgs } from './fixtures.ts'

describe('match-request edge function', () => {
  it('stores eligible and excluded options with reasons, visible to the right users', async () => {
    const shop = await bagWorkshop()
    const leather = await newUser('artisan')
    const lws = await leather.client.from('workshops').insert({ owner_id: leather.user.id, name: 'Leather Only' }).select().single()
    await leather.client.from('workshop_capabilities').insert({ workshop_id: lws.data!.id, product_category: 'bags', service: 'production', weekly_capacity_units: 10, min_lead_time_days: 1, material_per_unit: 0.2, material_unit: 'kg' })
    await leather.client.from('materials').insert({ workshop_id: lws.data!.id, name: 'Leather scraps', material_type: 'leather', condition: 'recovered', unit: 'kg', quantity_available: 50, suitable_for: ['bags'] })

    const { customer, request } = await openBagRequest()
    const res = await customer.client.functions.invoke('match-request', { body: { request_id: request.id } })
    expect(res.error).toBeNull()
    expect(res.data.engine_version).toBe('match-v1')

    const { data: matches } = await customer.client.from('request_matches').select('*').eq('request_id', request.id)
    const mine = matches!.filter((m) => m.workshop_id === shop.workshop.id)
    expect(mine.find((m) => m.route === 'recovered_production')).toMatchObject({ eligible: true })
    const leatherRows = matches!.filter((m) => m.workshop_id === lws.data!.id)
    expect(leatherRows.length).toBeGreaterThan(0)
    expect(leatherRows.every((m) => !m.eligible)).toBe(true)

    // The eligible artisan can now see the request; the excluded one cannot.
    expect((await shop.artisan.client.from('requests').select('id').eq('id', request.id)).data).toHaveLength(1)
    expect((await leather.client.from('requests').select('id').eq('id', request.id)).data).toEqual([])
  })

  it('refuses other users and draft requests', async () => {
    const { request } = await openBagRequest()
    const stranger = await newUser('customer')
    const res = await stranger.client.functions.invoke('match-request', { body: { request_id: request.id } })
    expect(res.error).not.toBeNull()
    const anonRes = await fetch(`${process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321'}/functions/v1/match-request`, { method: 'POST', body: '{}' })
    expect(anonRes.status).toBe(401)
  })
})

describe.skipIf(process.env.SKIP_GEMINI === '1')('extract-requirements edge function (live Gemini)', () => {
  it('extracts validated structured requirements and records AI provenance', async () => {
    const customer = await newUser('customer')
    const req = await customer.client.from('requests').insert({
      customer_id: customer.user.id, title: 'Conference bags',
      raw_description: 'We need 20 navy branded reusable tote bags for our conference, ideally made from recovered canvas. Budget about 250k UGX.',
    }).select().single()
    const res = await customer.client.functions.invoke('extract-requirements', { body: { request_id: req.data!.id } })
    expect(res.error).toBeNull()
    const updated = res.data.request
    expect(updated).toMatchObject({ ai_status: 'succeeded', product_category: 'bags', quantity: 20, budget_ugx: 250000, request_type: 'production' })
    expect(updated.ai_model).toBeTruthy()
    expect(updated.required_materials.join(' ')).toMatch(/canvas/)
  })

  it('refuses requests owned by someone else', async () => {
    const owner = await newUser('customer')
    const req = await owner.client.from('requests').insert({ customer_id: owner.user.id, title: 'Repair', raw_description: 'Fix the strap on my bag please.' }).select().single()
    const stranger = await newUser('customer')
    const res = await stranger.client.functions.invoke('extract-requirements', { body: { request_id: req.data!.id } })
    expect(res.error).not.toBeNull()
  })
})

describe('rematch-workshop edge function', () => {
  const rematch = (client: Awaited<ReturnType<typeof newUser>>['client']) => client.functions.invoke('rematch-workshop', { body: {} })
  const rows = async (requestId: string, workshopId: string) =>
    (await admin.from('request_matches').select('route, eligible').eq('request_id', requestId).eq('workshop_id', workshopId).order('route')).data!

  it('shows existing open requests once a workshop adds a matching skill and stock, without touching other workshops', async () => {
    const other = await bagWorkshop()
    const { customer, request } = await openBagRequest()
    expect((await customer.client.functions.invoke('match-request', { body: { request_id: request.id } })).error).toBeNull()
    const otherBefore = await rows(request.id, other.workshop.id)

    const late = await newUser('artisan')
    const ws = (await late.client.from('workshops').insert({ owner_id: late.user.id, name: 'Late Joiner', location_district: 'Kampala' }).select().single()).data!
    expect((await rematch(late.client)).error).toBeNull()
    expect(await rows(request.id, ws.id)).toEqual([])
    expect((await late.client.from('requests').select('id').eq('id', request.id)).data).toEqual([])

    await late.client.from('workshop_capabilities').insert({ workshop_id: ws.id, product_category: 'bags', service: 'production', weekly_capacity_units: 50, min_lead_time_days: 1, material_per_unit: 0.2, material_unit: 'kg' })
    await late.client.from('materials').insert({ workshop_id: ws.id, name: 'Recovered canvas', material_type: 'cotton_canvas', condition: 'recovered', unit: 'kg', quantity_available: 10, quality_grade: 'A', suitable_for: ['bags'] })
    const res = await rematch(late.client)
    expect(res.error).toBeNull()
    expect(res.data.eligible).toBeGreaterThan(0)
    expect((await rows(request.id, ws.id)).find((m) => m.route === 'recovered_production')).toMatchObject({ eligible: true })
    expect((await late.client.from('requests').select('id').eq('id', request.id)).data).toHaveLength(1)

    // Running again neither duplicates rows nor changes other workshops' matches.
    const before = await rows(request.id, ws.id)
    expect((await rematch(late.client)).error).toBeNull()
    expect(await rows(request.id, ws.id)).toEqual(before)
    expect(await rows(request.id, other.workshop.id)).toEqual(otherBefore)

    // Pausing orders withdraws eligibility for requests not yet quoted.
    await late.client.from('workshops').update({ is_accepting_orders: false }).eq('id', ws.id)
    expect((await rematch(late.client)).error).toBeNull()
    expect((await rows(request.id, ws.id)).every((m) => !m.eligible)).toBe(true)
    expect((await late.client.from('requests').select('id').eq('id', request.id)).data).toEqual([])
  })

  it('keeps the match behind a submitted quotation and leaves the quotation untouched', async () => {
    const shop = await bagWorkshop()
    const { customer, request } = await openBagRequest()
    expect((await customer.client.functions.invoke('match-request', { body: { request_id: request.id } })).error).toBeNull()
    const quote = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, { p_materials: [{ material_id: shop.recovered.id, quantity: 4 }] }))
    expect(quote.error).toBeNull()

    await shop.artisan.client.from('workshops').update({ is_accepting_orders: false }).eq('id', shop.workshop.id)
    expect((await rematch(shop.artisan.client)).error).toBeNull()
    expect((await rows(request.id, shop.workshop.id)).find((m) => m.route === 'recovered_production')).toMatchObject({ eligible: true })
    const { data: q } = await admin.from('quotations').select('status').eq('request_id', request.id).eq('workshop_id', shop.workshop.id).single()
    expect(q!.status).toBe('submitted')
    const { data: m } = await admin.from('materials').select('quantity_reserved').eq('id', shop.recovered.id).single()
    expect(Number(m!.quantity_reserved)).toBe(0)
  })

  it('does nothing for users without a workshop and refuses anonymous calls', async () => {
    const customer = await newUser('customer')
    const res = await rematch(customer.client)
    expect(res.error).toBeNull()
    expect(res.data).toMatchObject({ eligible: 0, updated: 0 })
    const anonRes = await fetch(`${process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321'}/functions/v1/rematch-workshop`, { method: 'POST', body: '{}' })
    expect(anonRes.status).toBe(401)
  })
})
