import { describe, expect, it } from 'vitest'
import { findOverReservedUsage, reservedQuantitiesByMaterial } from '../../src/domain/materialUsage.ts'

describe('reserved material usage', () => {
  it('aggregates repeated reservation lines by inventory item', () => {
    expect(reservedQuantitiesByMaterial([
      { material_id: 'canvas', quantity: 1.25 },
      { material_id: 'canvas', quantity: 0.75 },
      { material_id: null, quantity: 5 },
    ])).toEqual(new Map([['canvas', 2]]))
  })

  it('detects combined use above the reserved inventory quantity', () => {
    expect(findOverReservedUsage([
      { key: 1, material_id: 'canvas', quantity: '2' },
      { key: 2, material_id: 'canvas', quantity: '1.001' },
    ], [{ material_id: 'canvas', quantity: 3 }])).toEqual({
      materialId: 'canvas',
      used: 3.001,
      reserved: 3,
    })
  })

  it('allows exact reserved quantity and materials not linked to inventory', () => {
    expect(findOverReservedUsage([
      { key: 1, material_id: 'canvas', quantity: '3' },
      { key: 2, material_id: '', quantity: '50' },
    ], [{ material_id: 'canvas', quantity: 3 }])).toBeNull()
  })
})
