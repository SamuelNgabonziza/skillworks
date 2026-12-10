import { describe, expect, it } from 'vitest'
import { admin, newUser } from './helpers.ts'

async function artisanWithMaterial() {
  const artisan = await newUser('artisan')
  const ws = await artisan.client.from('workshops').insert({ owner_id: artisan.user.id, name: 'Guarded Workshop' }).select().single()
  expect(ws.error).toBeNull()
  const mat = await artisan.client
    .from('materials')
    .insert({ workshop_id: ws.data!.id, name: 'Denim offcuts', material_type: 'denim', condition: 'recovered', unit: 'kg', quantity_available: 5 })
    .select()
    .single()
  expect(mat.error).toBeNull()
  return { artisan, workshop: ws.data!, material: mat.data! }
}

describe('privileged columns and edit guards', () => {
  it('does not let artisans change reserved quantities', async () => {
    const { artisan, workshop, material } = await artisanWithMaterial()
    const upd = await artisan.client.from('materials').update({ quantity_reserved: 0 }).eq('id', material.id)
    expect(upd.error).not.toBeNull()
    const ins = await artisan.client
      .from('materials')
      .insert({ workshop_id: workshop.id, name: 'Canvas', material_type: 'canvas', condition: 'new', unit: 'kg', quantity_available: 5, quantity_reserved: 2 })
    expect(ins.error).not.toBeNull()
    const ok = await artisan.client.from('materials').update({ quantity_available: 7 }).eq('id', material.id)
    expect(ok.error).toBeNull()
  })

  it('does not let workshop owners change is_demo', async () => {
    const { artisan, workshop } = await artisanWithMaterial()
    const upd = await artisan.client.from('workshops').update({ is_demo: true }).eq('id', workshop.id)
    expect(upd.error).not.toBeNull()
    const ok = await artisan.client.from('workshops').update({ description: 'Bags and repairs' }).eq('id', workshop.id)
    expect(ok.error).toBeNull()
  })

  it('does not let customers write AI extraction evidence', async () => {
    const customer = await newUser('customer')
    const forged = await customer.client.from('requests').insert({
      customer_id: customer.user.id, title: 'Bags', raw_description: '20 reusable bags please',
      ai_status: 'succeeded', ai_model: 'fake-model', ai_extraction: { quantity: 20 },
    })
    expect(forged.error).not.toBeNull()
    const ok = await customer.client.from('requests').insert({ customer_id: customer.user.id, title: 'Bags', raw_description: '20 reusable bags please' }).select().single()
    expect(ok.error).toBeNull()
    const upd = await customer.client.from('requests').update({ ai_status: 'succeeded' }).eq('id', ok.data!.id)
    expect(upd.error).not.toBeNull()
  })

  it('blocks requirement edits once a quotation has been submitted', async () => {
    const customer = await newUser('customer')
    const req = await customer.client.from('requests').insert({ customer_id: customer.user.id, title: 'Bags', raw_description: '20 reusable bags please', quantity: 20 }).select().single()
    expect(req.error).toBeNull()
    const { workshop } = await artisanWithMaterial()
    const opened = await admin.from('requests').update({ status: 'open' }).eq('id', req.data!.id)
    expect(opened.error).toBeNull()
    const q = await admin.from('quotations').insert({
      request_id: req.data!.id, workshop_id: workshop.id, route: 'recovered_production', total_price_ugx: 240000,
      expected_completion_date: '2027-01-15', method: 'Recovered canvas', valid_until: '2027-01-10',
    })
    expect(q.error).toBeNull()
    const edit = await customer.client.from('requests').update({ quantity: 30 }).eq('id', req.data!.id)
    expect(edit.error).not.toBeNull()
    const { data } = await customer.client.from('requests').select('quantity').eq('id', req.data!.id).single()
    expect(data!.quantity).toBe(20)
  })
})
