import { describe, expect, it } from 'vitest'
import { formatPercent, formatQuantity, formatUGX, humanize } from '../../src/utils/format.ts'

describe('format helpers', () => {
  it('formats UGX integers, including negative savings', () => {
    expect(formatUGX(240000)).toBe('UGX 240,000')
    expect(formatUGX(-15000)).toBe('−UGX 15,000')
  })
  it('shows missing evidence as unavailable', () => {
    expect(formatUGX(null)).toBe('Unavailable')
    expect(formatQuantity(undefined, 'kg')).toBe('Unavailable')
    expect(formatPercent(Number.NaN)).toBe('Unavailable')
  })
  it('formats quantities and percentages', () => {
    expect(formatQuantity(3, 'kg')).toBe('3 kg')
    expect(formatQuantity(1.23456, 'm')).toBe('1.235 m')
    expect(formatPercent(75)).toBe('75%')
  })
  it('humanizes enum values', () => {
    expect(humanize('recovered_production')).toBe('Recovered production')
  })
})
