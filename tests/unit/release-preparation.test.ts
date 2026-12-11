import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { isFurnitureFeatureEnabled } from '../../src/config/features.ts'
import { requestUpdatePayload } from '../../src/domain/requestPayload.ts'
import { newRequestPath, registrationPath, safeAppDestination, signInPath } from '../../src/utils/navigation.ts'
import type { RequirementFields } from '../../src/types/requirements.ts'
import { buildPublicSitemap, normalizePublicSiteUrl } from '../../vite.config.ts'

const requestFields: RequirementFields = {
  request_type: 'repair',
  product_category: 'bags',
  product: 'Tote bag',
  quantity: 1,
  dimensions: null,
  colour: null,
  intended_use: null,
  required_materials: [],
  material_preference: 'no_preference',
  budget_ugx: null,
  budget_is_mandatory: false,
  deadline: null,
  special_requirements: null,
  location_district: null,
  existing_item_available: false,
  required_specialties: [],
}

describe('early-release compatibility', () => {
  it('keeps furniture disabled unless explicitly enabled', () => {
    expect(isFurnitureFeatureEnabled(undefined)).toBe(false)
    expect(isFurnitureFeatureEnabled('false')).toBe(false)
    expect(isFurnitureFeatureEnabled('true')).toBe(true)
  })

  it('omits furniture-migration fields from legacy request writes', () => {
    const payload = requestUpdatePayload(requestFields, false)
    expect(payload).not.toHaveProperty('existing_item_available')
    expect(payload).not.toHaveProperty('required_specialties')
    expect(payload).toHaveProperty('product_category', 'bags')
  })

  it('retains the extended fields only when furniture is enabled', () => {
    expect(requestUpdatePayload(requestFields, true)).toMatchObject({
      existing_item_available: false,
      required_specialties: [],
    })
  })

  it('rejects a furniture request when its migration-dependent feature is disabled', () => {
    expect(() => requestUpdatePayload({ ...requestFields, product_category: 'furniture' }, false))
      .toThrow('Furniture requests are not available in this release.')
  })
})

describe('request navigation', () => {
  it('carries request type and category through registration', () => {
    const request = newRequestPath('production', 'bags')
    expect(request).toBe('/app/requests/new?type=production&category=bags')
    expect(registrationPath('customer', request)).toBe('/register?role=customer&next=%2Fapp%2Frequests%2Fnew%3Ftype%3Dproduction%26category%3Dbags')
    expect(signInPath(request)).toBe('/signin?next=%2Fapp%2Frequests%2Fnew%3Ftype%3Dproduction%26category%3Dbags')
  })

  it('allows only same-origin application destinations after authentication', () => {
    expect(safeAppDestination('/app/requests/new?type=repair')).toBe('/app/requests/new?type=repair')
    expect(safeAppDestination('https://attacker.invalid/app')).toBe('/app')
    expect(safeAppDestination('//attacker.invalid')).toBe('/app')
    expect(safeAppDestination('/app/../signin')).toBe('/app')
  })
})

describe('public release metadata and routing', () => {
  it('requires a confirmed HTTPS origin before creating canonical metadata', () => {
    expect(normalizePublicSiteUrl(undefined)).toBeUndefined()
    expect(normalizePublicSiteUrl('https://example.invalid/')).toBe('https://example.invalid')
    expect(() => normalizePublicSiteUrl('http://example.invalid')).toThrow(/HTTPS origin/)
    expect(() => normalizePublicSiteUrl('https://example.invalid/path')).toThrow(/without a path/)
  })

  it('keeps the generated sitemap limited to the public homepage', () => {
    const sitemap = buildPublicSitemap('https://example.invalid')
    expect(sitemap).toContain('<loc>https://example.invalid/</loc>')
    expect(sitemap).not.toContain('/app')
    expect(sitemap).not.toContain('/orders')
  })

  it('rewrites only known client routes and marks them non-indexable', () => {
    const configPath = fileURLToPath(new URL('../../vercel.json', import.meta.url))
    const config = JSON.parse(readFileSync(configPath, 'utf8')) as {
      rewrites: Array<{ source: string; destination: string }>
      headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>
    }
    expect(config.rewrites.map(({ source }) => source)).toEqual([
      '/app',
      '/app/:path*',
      '/signin',
      '/register',
      '/forgot-password',
      '/reset-password',
    ])
    expect(config.rewrites.every(({ destination }) => destination === '/index.html')).toBe(true)
    for (const route of ['/app', '/app/:path*', '/signin', '/register', '/forgot-password', '/reset-password']) {
      expect(config.headers.some((entry) => entry.source === route && entry.headers.some(
        (header) => header.key === 'X-Robots-Tag' && header.value === 'noindex, nofollow',
      ))).toBe(true)
    }
  })
})
