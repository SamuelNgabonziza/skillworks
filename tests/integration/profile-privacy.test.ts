import { describe, expect, it } from 'vitest'
import { admin, newUser } from './helpers.ts'

describe('profile privacy', () => {
  it('shows counterparties names only, never phone numbers', async () => {
    const customer = await newUser('customer')
    await customer.client.from('profiles').update({ phone: '+256700000001' }).eq('id', customer.user.id)
    const artisan = await newUser('artisan')
    const outsider = await newUser('artisan')
    const ws = await artisan.client.from('workshops').insert({ owner_id: artisan.user.id, name: 'Name Only Workshop' }).select().single()
    const req = await customer.client.from('requests').insert({ customer_id: customer.user.id, title: 'Bags', raw_description: '20 reusable bags please' }).select().single()
    await admin.from('requests').update({ status: 'open' }).eq('id', req.data!.id)
    const q = await admin.from('quotations').insert({
      request_id: req.data!.id, workshop_id: ws.data!.id, route: 'recovered_production', total_price_ugx: 240000,
      expected_completion_date: '2027-01-15', method: 'Recovered canvas', valid_until: '2027-01-10',
    })
    expect(q.error).toBeNull()

    const rows = await artisan.client.from('profiles').select('id, phone').eq('id', customer.user.id)
    expect(rows.data).toEqual([])
    const names = await artisan.client.rpc('get_display_names', { p_ids: [customer.user.id] })
    expect(names.error).toBeNull()
    expect(names.data).toEqual([{ id: customer.user.id, full_name: expect.any(String) }])
    expect(JSON.stringify(names.data)).not.toContain('+256')

    const back = await customer.client.rpc('get_display_names', { p_ids: [artisan.user.id] })
    expect(back.data).toHaveLength(1)

    const none = await outsider.client.rpc('get_display_names', { p_ids: [customer.user.id] })
    expect(none.data).toEqual([])

    const own = await customer.client.from('profiles').select('phone').eq('id', customer.user.id).single()
    expect(own.data!.phone).toBe('+256700000001')
  })
})
