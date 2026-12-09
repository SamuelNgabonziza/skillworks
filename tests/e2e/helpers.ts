import { expect, type Page } from '@playwright/test'

export const unique = () => `${Date.now()}-${Math.floor(Math.random() * 1e6)}`
export const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)

export async function register(page: Page, role: 'customer' | 'artisan', name: string) {
  await page.goto(`/register?role=${role}`)
  await page.getByLabel('Full name').fill(name)
  await page.getByLabel('Email').fill(`e2e-${role}-${unique()}@example.test`)
  await page.getByLabel('Password').fill('E2e-password-123')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: `Welcome, ${name}` })).toBeVisible()
}
