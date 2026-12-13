import { randomUUID } from 'node:crypto'
import { appendFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { welcomeHeading } from './helpers.ts'

const unique = () => `${Date.now()}-${Math.floor(Math.random() * 1e6)}`
// Hosted Auth rejects reserved test domains; live runs set E2E_EMAIL_DOMAIN to one it accepts.
const emailDomain = process.env.E2E_EMAIL_DOMAIN ?? 'example.test'

/** Live runs record each self-registered account so scripts/cleanup-live-e2e.ts removes it afterwards. */
async function recordForCleanup(page: Page) {
  if (!process.env.E2E_LIVE_USERS_FILE) return
  const id = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('sb-') && k.endsWith('-auth-token'))
    return key ? (JSON.parse(localStorage.getItem(key)!) as { user?: { id?: string } }).user?.id : undefined
  })
  expect(id, 'signed-in user id').toBeTruthy()
  appendFileSync(process.env.E2E_LIVE_USERS_FILE, `${id}\n`)
}

test('landing page explains the product and offers sign-in', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Give things a longer life.')
  const menuButton = page.getByRole('banner').getByRole('button', { name: 'Open menu' })
  if (await menuButton.isVisible()) await menuButton.click()
  await expect(page.getByRole('banner').getByRole('link', { name: 'Sign in' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'What would you like to work on?' })).toBeVisible()
})

for (const role of ['customer', 'artisan'] as const) {
  test(`${role} can register, sign out and sign back in`, async ({ page }) => {
    const email = `e2e-${role}-${unique()}@${emailDomain}`
    const password = `E2E-${randomUUID()}-Aa1!`
    await page.goto(`/register?role=${role}`)
    await page.getByLabel('Full name').fill(`E2E ${role}`)
    await page.getByLabel('Email').fill(email)
    const passwordBox = page.getByLabel('Password', { exact: true })
    await passwordBox.fill(password)
    await expect(passwordBox).toHaveAttribute('type', 'password')
    await page.getByRole('button', { name: 'Show password' }).click()
    await expect(passwordBox).toHaveAttribute('type', 'text')
    await expect(passwordBox).toHaveValue(password)
    await page.getByRole('button', { name: 'Hide password' }).click()
    await expect(passwordBox).toHaveAttribute('type', 'password')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(welcomeHeading(page, `E2E ${role}`)).toBeVisible()
    await recordForCleanup(page)

    await page.reload()
    await expect(welcomeHeading(page, `E2E ${role}`)).toBeVisible()

    const menu = page.getByRole('button', { name: 'Open menu' })
    if (await menu.isVisible()) await menu.click()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Give things a longer life.')

    await page.goto('/app')
    await expect(page).toHaveURL(/\/signin\?next=%2Fapp$/)
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(welcomeHeading(page, `E2E ${role}`)).toBeVisible()
  })
}
