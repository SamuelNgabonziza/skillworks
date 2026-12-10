import { expect, test, type Page } from '@playwright/test'
import { confirmDialog, inDays, register, unique } from './helpers.ts'

async function setUpWorkshop(page: Page, name: string) {
  await page.goto('/app/workshop')
  await page.locator('#ws-name').fill(name)
  await page.locator('#ws-district').fill('Kampala')
  await page.getByRole('button', { name: 'Create workshop' }).click()
  await expect(page.getByText('Workshop profile saved.')).toBeVisible()

  await page.locator('#cap-capacity').fill('50')
  await page.locator('#cap-lead').fill('2')
  await page.locator('#cap-per-unit').fill('0.2')
  await page.getByRole('button', { name: 'Add capability' }).click()
  await expect(page.getByText('50 units/week')).toBeVisible()

  const addMaterial = async (label: string, condition: 'recovered' | 'new', qty: string) => {
    await page.locator('#mat-name').fill(label)
    await page.locator('#mat-type').fill('cotton_canvas')
    await page.locator('#mat-cond').selectOption(condition)
    await page.locator('#mat-qty').fill(qty)
    await page.getByRole('button', { name: 'Add material' }).last().click()
    await expect(page.getByRole('row', { name: new RegExp(label) })).toBeVisible()
  }
  await addMaterial('Recovered canvas offcuts', 'recovered', '3')
  await addMaterial('New cotton canvas', 'new', '10')
}

test('full circular transaction: request → match → quotations → order → fulfilment → verified impact', async ({ browser }) => {
  test.setTimeout(180_000)
  const artisanCtx = await browser.newContext()
  const customerCtx = await browser.newContext()
  const artisan = await artisanCtx.newPage()
  const customer = await customerCtx.newPage()
  for (const p of [artisan, customer]) p.on('dialog', (d) => d.accept())

  await register(artisan, 'artisan', 'Amina Artisan')
  await setUpWorkshop(artisan, `Amina Bag Works ${unique()}`)

  await register(customer, 'customer', 'Chris Customer')
  await customer.goto('/app/requests/new')
  await customer.locator('#nr-title').fill('20 branded reusable bags')
  await customer.locator('#nr-description').fill('Twenty navy branded tote bags for a conference, ideally from recovered canvas.')
  await customer.getByRole('button', { name: 'Continue with manual entry' }).click()
  await expect(customer).toHaveURL(/\/app\/requests\/[0-9a-f-]{36}$/)
  const requestId = customer.url().split('/').pop()!

  await customer.locator('#rq-category').selectOption('bags')
  await customer.locator('#rq-quantity').fill('20')
  await customer.getByText('More details: dimensions, materials, budget and timing').click()
  await customer.locator('#rq-materials').fill('canvas')
  await customer.locator('#rq-materials').blur()
  await customer.locator('#rq-preference').selectOption('prefer_recovered')
  await customer.locator('#rq-deadline').fill(inDays(30))
  await customer.locator('#rq-district').fill('Kampala')
  await customer.getByRole('button', { name: 'Confirm and find Service Providers' }).click()
  await confirmDialog(customer, 'Confirm and find providers')
  await expect(customer.getByText('Open for quotations')).toBeVisible()
  await expect(customer.getByTestId('match').filter({ hasText: 'Amina Bag Works' }).first()).toBeVisible()
  await expect(customer.getByTestId('match').filter({ hasText: 'Recovered material covers 75%' }).first()).toBeVisible()

  await artisan.goto('/app/incoming')
  await expect(artisan.getByText('20 branded reusable bags').first()).toBeVisible()
  await artisan.goto(`/app/incoming/${requestId}`)
  await expect(artisan.getByText('Chris Customer')).toBeVisible()

  const quote = async (route: string, price: string) => {
    await artisan.locator('#q-route').selectOption(route)
    await artisan.locator('#q-price').fill(price)
    await artisan.locator('#q-completion').fill(inDays(10))
    await artisan.locator('#q-method').fill('Cut and sew with screen-printed logo.')
    await artisan.getByRole('button', { name: 'Send quotation' }).click()
    await expect(artisan.getByText('Quotation sent', { exact: true })).toBeVisible()
  }
  await quote('recovered_production', '240000')
  await expect(artisan.getByText('UGX 240,000')).toBeVisible()
  await artisan.getByRole('button', { name: 'Add alternative quotation' }).click()
  await quote('new_production', '280000')
  await expect(artisan.getByText('UGX 280,000')).toBeVisible()

  await customer.reload()
  const circular = customer.getByTestId('quotation').filter({ hasText: 'UGX 240,000' })
  await expect(circular).toContainText('Recommended')
  await expect(circular).toContainText('UGX 40,000')
  await expect(circular).toContainText('75%')
  await circular.getByRole('button', { name: 'Accept this quotation' }).click()
  await confirmDialog(customer, 'Accept quotation')
  await expect(customer).toHaveURL(/\/app\/orders\/[0-9a-f-]{36}$/)
  await expect(customer.getByText('Waiting for the Service Provider to accept.', { exact: false })).toBeVisible()
  const orderUrl = new URL(customer.url()).pathname

  await artisan.goto(orderUrl)
  await artisan.getByRole('button', { name: 'Accept order' }).click()
  await confirmDialog(artisan, 'Accept order')
  await artisan.getByRole('button', { name: 'Start work' }).click()
  await confirmDialog(artisan, 'Start work')
  await expect(artisan.getByRole('button', { name: 'Mark ready for customer' })).toBeDisabled()
  await artisan.getByRole('button', { name: 'Save material use' }).click()
  await expect(artisan.getByText('(measured)').first()).toBeVisible()
  await artisan.getByRole('button', { name: 'Mark ready for customer' }).click()
  await confirmDialog(artisan, 'Mark ready')
  await expect(artisan.getByText('Ready for confirmation').first()).toBeVisible()

  await customer.reload()
  await customer.getByRole('button', { name: 'Confirm completion' }).click()
  await confirmDialog(customer, 'Confirm completion')
  const impact = customer.getByTestId('impact')
  await expect(impact).toContainText('3 kg')
  await expect(impact).toContainText('75%')
  await expect(impact).toContainText('UGX 40,000')
  await expect(impact).toContainText('UGX 12,000')

  // Persisted across refresh and visible to both parties.
  await customer.reload()
  await expect(customer.getByTestId('impact')).toContainText('UGX 40,000')
  await artisan.reload()
  await expect(artisan.getByTestId('impact')).toContainText('UGX 228,000')
  await artisan.goto('/app/workshop')
  await expect(artisan.getByRole('row', { name: /Recovered canvas offcuts/ })).toContainText('0 kg')

  await customer.goto('/app')
  const yourImpact = customer.getByTestId('customer-impact')
  await expect(yourImpact).toContainText('3 kg recovered')
  await expect(yourImpact).toContainText('75% less new (kg)')
  await expect(yourImpact).toContainText('UGX 40,000')
  await artisanCtx.close()
  await customerCtx.close()
})

test('AI failure falls back to manual entry with a clear message', async ({ page }) => {
  await register(page, 'customer', 'Fallback Customer')
  await page.route('**/functions/v1/extract-requirements', (route) =>
    route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'AI extraction is unavailable right now. Please enter the details manually.' }) }),
  )
  await page.goto('/app/requests/new')
  await page.locator('#nr-title').fill('Repair my bag strap')
  await page.locator('#nr-description').fill('The strap of my canvas bag is torn and needs re-stitching.')
  await page.getByRole('button', { name: 'Extract with AI' }).click()
  await expect(page.getByText('AI extraction unavailable')).toBeVisible()
  await expect(page.getByText('You can fill in the requirements below yourself.')).toBeVisible()
  await expect(page.locator('#rq-category')).toBeEditable()
})

test('artisans cannot open customer pages', async ({ page }) => {
  await register(page, 'artisan', 'Curious Artisan')
  await page.goto('/app/requests/new')
  await expect(page.getByText('This page is only available to customer accounts.')).toBeVisible()
})

test('live Gemini extraction drafts requirements the customer then confirms', async ({ page }) => {
  test.skip(!process.env.E2E_LIVE_GEMINI, 'Set E2E_LIVE_GEMINI=1 to call the real Gemini API through the local Edge Function.')
  test.setTimeout(120_000)
  await register(page, 'customer', 'Gemini Customer')
  await page.goto('/app/requests/new')
  await page.locator('#nr-title').fill('Conference tote bags')
  await page.locator('#nr-description').fill('I need 20 navy tote bags with our logo for a conference in Kampala. Recovered canvas preferred. Budget about UGX 260,000.')
  await page.getByRole('button', { name: 'Extract with AI' }).click()
  await expect(page).toHaveURL(/\/app\/requests\/[0-9a-f-]{36}$/, { timeout: 90_000 })
  await expect(page.getByText(/AI draft · review required/)).toBeVisible()
  await expect(page.locator('#rq-category')).toHaveValue('bags')
  await expect(page.locator('#rq-quantity')).toHaveValue('20')
  await page.getByRole('button', { name: 'Confirm and find Service Providers' }).click()
  await confirmDialog(page, 'Confirm and find providers')
  await expect(page.getByText('AI-assisted · confirmed by you')).toBeVisible()
  await expect(page.getByText('Open for quotations')).toBeVisible()
})
