import { appendFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'

export const unique = () => `${Date.now()}-${Math.floor(Math.random() * 1e6)}`
export const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)

/**
 * Hosted projects keep email confirmation on, so live runs (E2E_LIVE_SERVICE_ROLE_KEY + E2E_LIVE_SUPABASE_URL)
 * create a confirmed account through the Auth admin API, record its id for cleanup, then sign in through the UI.
 */
async function registerConfirmed(page: Page, role: 'customer' | 'artisan', name: string) {
  const url = process.env.E2E_LIVE_SUPABASE_URL!
  const key = process.env.E2E_LIVE_SERVICE_ROLE_KEY!
  const email = `e2e-live-${role}-${unique()}@skillworks.example`
  const password = `E2e-${crypto.randomUUID()}`
  const res = await fetch(`${url}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: name, role } }),
  })
  expect(res.ok, `create ${role}: HTTP ${res.status}`).toBe(true)
  const user = (await res.json()) as { id: string }
  if (process.env.E2E_LIVE_USERS_FILE) appendFileSync(process.env.E2E_LIVE_USERS_FILE, `${user.id}\n`)
  await page.goto('/signin')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(welcomeHeading(page, name)).toBeVisible()
}

export async function register(page: Page, role: 'customer' | 'artisan', name: string) {
  if (process.env.E2E_LIVE_SERVICE_ROLE_KEY) return registerConfirmed(page, role, name)
  await page.goto(`/register?role=${role}`)
  await page.getByLabel('Full name').fill(name)
  await page.getByLabel('Email').fill(`e2e-${role}-${unique()}@example.test`)
  await page.getByLabel('Password', { exact: true }).fill('E2e-password-123')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(welcomeHeading(page, name)).toBeVisible()
}

/** Customer home greets by first name; the provider dashboard greets by full name. */
export const welcomeHeading = (page: Page, name: string) =>
  page.getByRole('heading', { level: 1, name: new RegExp(`^Welcome, ${name.split(' ')[0]}`) })

/** Confirms the branded confirmation dialog opened by a critical action. */
export async function confirmDialog(page: Page, label: string) {
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: label }).click()
  await expect(dialog).toBeHidden({ timeout: 30_000 })
}
