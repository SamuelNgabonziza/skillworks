import { describe, expect, it } from 'vitest'
import { anon, newUser } from './helpers.ts'

describe('authentication and profiles', () => {
  it('creates a customer profile on sign-up', async () => {
    const { client, user } = await newUser('customer')
    const { data, error } = await client.from('profiles').select('*').eq('id', user.id).single()
    expect(error).toBeNull()
    expect(data?.role).toBe('customer')
    expect(data?.is_admin).toBe(false)
  })

  it('creates an artisan profile on sign-up', async () => {
    const { client, user } = await newUser('artisan')
    const { data } = await client.from('profiles').select('role').eq('id', user.id).single()
    expect(data?.role).toBe('artisan')
  })

  it('ignores attempts to self-assign admin or unknown roles at sign-up', async () => {
    const { client, user } = await newUser('customer', { role: 'admin', is_admin: true })
    const { data } = await client.from('profiles').select('role, is_admin').eq('id', user.id).single()
    expect(data).toEqual({ role: 'customer', is_admin: false })
  })

  it('prevents clients from changing their role or admin flag', async () => {
    const { client, user } = await newUser('customer')
    const r1 = await client.from('profiles').update({ is_admin: true }).eq('id', user.id)
    expect(r1.error).not.toBeNull()
    const r2 = await client.from('profiles').update({ role: 'artisan' }).eq('id', user.id)
    expect(r2.error).not.toBeNull()
    const ok = await client.from('profiles').update({ full_name: 'Renamed Customer' }).eq('id', user.id)
    expect(ok.error).toBeNull()
    const { data } = await client.from('profiles').select('role, is_admin, full_name').eq('id', user.id).single()
    expect(data).toEqual({ role: 'customer', is_admin: false, full_name: 'Renamed Customer' })
  })

  it('persists the session across sign-out and sign-in', async () => {
    const { client, email, password, user } = await newUser('customer')
    await client.auth.signOut()
    const fresh = anon()
    const { data, error } = await fresh.auth.signInWithPassword({ email, password })
    expect(error).toBeNull()
    expect(data.user?.id).toBe(user.id)
  })
})

describe('row level security', () => {
  it('blocks anonymous reads of application data', async () => {
    const client = anon()
    for (const table of ['profiles', 'workshops', 'requests', 'orders', 'materials', 'impact_records'] as const) {
      const { data, error } = await client.from(table).select('id').limit(1)
      expect(error !== null || (data ?? []).length === 0).toBe(true)
    }
  })

  it('hides other users profiles', async () => {
    const a = await newUser('customer')
    const b = await newUser('customer')
    const { data } = await a.client.from('profiles').select('id').eq('id', b.user.id)
    expect(data).toEqual([])
  })

  it('only lets artisans create a workshop for themselves', async () => {
    const customer = await newUser('customer')
    const c = await customer.client.from('workshops').insert({ owner_id: customer.user.id, name: 'Not allowed' })
    expect(c.error).not.toBeNull()

    const artisan = await newUser('artisan')
    const other = await newUser('artisan')
    const spoof = await artisan.client.from('workshops').insert({ owner_id: other.user.id, name: 'Spoofed' })
    expect(spoof.error).not.toBeNull()
    const ok = await artisan.client.from('workshops').insert({ owner_id: artisan.user.id, name: 'Real Workshop' }).select().single()
    expect(ok.error).toBeNull()
  })

  it('keeps material inventory private to the owning workshop', async () => {
    const artisan = await newUser('artisan')
    const ws = await artisan.client.from('workshops').insert({ owner_id: artisan.user.id, name: 'Private Inventory Ltd' }).select().single()
    const mat = await artisan.client
      .from('materials')
      .insert({ workshop_id: ws.data!.id, name: 'Canvas offcuts', material_type: 'cotton_canvas', condition: 'recovered', unit: 'kg', quantity_available: 5 })
      .select()
      .single()
    expect(mat.error).toBeNull()
    const outsider = await newUser('artisan')
    const { data } = await outsider.client.from('materials').select('id').eq('id', mat.data!.id)
    expect(data).toEqual([])
  })

  it('only lets customers create requests, and only as drafts they own', async () => {
    const artisan = await newUser('artisan')
    const bad = await artisan.client.from('requests').insert({ customer_id: artisan.user.id, title: 'Bags', raw_description: '20 reusable bags please' })
    expect(bad.error).not.toBeNull()

    const customer = await newUser('customer')
    const forged = await customer.client
      .from('requests')
      .insert({ customer_id: customer.user.id, title: 'Bags', raw_description: '20 reusable bags please', status: 'completed' })
    expect(forged.error).not.toBeNull()
    const ok = await customer.client.from('requests').insert({ customer_id: customer.user.id, title: 'Bags', raw_description: '20 reusable bags please' }).select().single()
    expect(ok.error).toBeNull()

    const other = await newUser('customer')
    const { data } = await other.client.from('requests').select('id').eq('id', ok.data!.id)
    expect(data).toEqual([])
  })
})
