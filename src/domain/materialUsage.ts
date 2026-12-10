export interface ReservedMaterialLine {
  material_id: string | null
  quantity: number | string
}

export interface MaterialUsageLine {
  key: number
  material_id: string
  quantity: string
}

export function reservedQuantitiesByMaterial(lines: readonly ReservedMaterialLine[]): Map<string, number> {
  const quantities = new Map<string, number>()
  for (const line of lines) {
    if (!line.material_id) continue
    quantities.set(line.material_id, (quantities.get(line.material_id) ?? 0) + Number(line.quantity))
  }
  return quantities
}

export function findOverReservedUsage(
  lines: readonly MaterialUsageLine[],
  reservations: readonly ReservedMaterialLine[],
): { materialId: string; used: number; reserved: number } | null {
  const reserved = reservedQuantitiesByMaterial(reservations)
  const used = new Map<string, number>()
  for (const line of lines) {
    if (!line.material_id) continue
    const quantity = Number(line.quantity)
    if (Number.isFinite(quantity) && quantity > 0) {
      used.set(line.material_id, (used.get(line.material_id) ?? 0) + quantity)
    }
  }

  for (const [materialId, quantity] of used) {
    const limit = reserved.get(materialId) ?? 0
    if (quantity > limit + 1e-9) return { materialId, used: quantity, reserved: limit }
  }
  return null
}
