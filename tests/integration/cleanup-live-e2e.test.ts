import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { admin, SERVICE_KEY, SUPABASE_URL } from './helpers.ts'
import { bagWorkshop, matchEligible, openBagRequest, quotationArgs } from './fixtures.ts'

type Shop = Awaited<ReturnType<typeof bagWorkshop>>

async function acceptedOrder(shop: Shop, recoveredKg: number) {
  const { customer, request } = await openBagRequest()
  await matchEligible(request.id, shop.workshop.id)
  const quote = await shop.artisan.client.rpc('submit_quotation', quotationArgs(request.id, {
    p_materials: [{ material_id: shop.recovered.id, quantity: recoveredKg }],
  }))
  expect(quote.error).toBeNull()
  const order = await customer.client.rpc('accept_quotation', { p_quotation_id: quote.data!.id })
  expect(order.error).toBeNull()
  return { customer, request, order: order.data! }
}

const reserved = async (id: string) =>
  Number((await admin.from('materials').select('quantity_reserved').eq('id', id).single()).data!.quantity_reserved)

describe('live E2E cleanup script', () => {
  it('removes an interrupted run holding reserved stock and leaves other records intact', async () => {
    const otherShop = await bagWorkshop()
    const otherOrder = await acceptedOrder(otherShop, 3)

    const testShop = await bagWorkshop()
    const testOwnOrder = await acceptedOrder(testShop, 4)
    const testCustomerOrder = await acceptedOrder(otherShop, 2)
    const pendingQuote = await openBagRequest()
    await matchEligible(pendingQuote.request.id, testShop.workshop.id)
    const submitted = await testShop.artisan.client.rpc('submit_quotation', quotationArgs(pendingQuote.request.id, {
      p_route: 'new_production', p_baseline_new_material_qty: null, p_baseline_unit: null,
      p_materials: [{ material_id: testShop.fresh.id, quantity: 1 }],
    }))
    expect(submitted.error).toBeNull()

    expect(await reserved(testShop.recovered.id)).toBe(4)
    expect(await reserved(otherShop.recovered.id)).toBe(5)

    const testUsers = [testShop.artisan.user.id, testOwnOrder.customer.user.id, testCustomerOrder.customer.user.id]
    const usersFile = join(mkdtempSync(join(tmpdir(), 'cleanup-')), 'users.txt')
    writeFileSync(usersFile, testUsers.join('\n'))
    const output = execFileSync('node', ['scripts/cleanup-live-e2e.ts'], {
      env: { ...process.env, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY, E2E_LIVE_USERS_FILE: usersFile },
      encoding: 'utf8',
    })
    expect(output).toContain('PASS')

    const left = await admin.from('profiles').select('id').in('id', testUsers)
    expect(left.data).toEqual([])
    expect((await admin.from('workshops').select('id').eq('id', testShop.workshop.id)).data).toEqual([])
    expect((await admin.from('orders').select('id').in('id', [testOwnOrder.order.id, testCustomerOrder.order.id])).data).toEqual([])

    // Records not created by the listed accounts survive, and the other workshop gets back only the test's reservation.
    const kept = await admin.from('orders').select('id, status').eq('id', otherOrder.order.id).single()
    expect(kept.data?.status).toBe('pending_acceptance')
    expect(await reserved(otherShop.recovered.id)).toBe(3)
    const keptUsers = await admin.from('profiles').select('id').in('id', [otherShop.artisan.user.id, otherOrder.customer.user.id, pendingQuote.customer.user.id])
    expect(keptUsers.data).toHaveLength(3)
    expect((await admin.from('requests').select('id').eq('id', pendingQuote.request.id)).data).toHaveLength(1)
  })
})
