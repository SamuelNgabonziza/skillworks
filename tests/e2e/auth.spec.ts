import { expect, test } from '@playwright/test'

const unique = () => `${Date.now()}-${Math.floor(Math.random() * 1e6)}`

test('landing page explains the product and offers sign-in', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Empowering People')
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Repair' })).toBeVisible()
})

for (const role of ['customer', 'artisan'] as const) {
  test(`${role} can register, sign out and sign back in`, async ({ page }) => {
    const email = `e2e-${role}-${unique()}@example.test`
    const password = 'E2e-password-123'
    await page.goto(`/register?role=${role}`)
    await page.getByLabel('Full name').fill(`E2E ${role}`)
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(password)
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByRole('heading', { name: `Welcome, E2E ${role}` })).toBeVisible()

    await page.reload()
    await expect(page.getByRole('heading', { name: `Welcome, E2E ${role}` })).toBeVisible()

    const menu = page.getByRole('button', { name: 'Open menu' })
    if (await menu.isVisible()) await menu.click()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Empowering People')

    await page.goto('/app')
    await expect(page).toHaveURL(/\/signin$/)
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('heading', { name: `Welcome, E2E ${role}` })).toBeVisible()
  })
}
