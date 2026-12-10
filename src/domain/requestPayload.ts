import type { RequirementFields } from '../types/requirements.ts'

export function requestUpdatePayload(fields: RequirementFields, furnitureEnabled: boolean): Partial<RequirementFields> {
  if (!furnitureEnabled && fields.product_category === 'furniture')
    throw new Error('Furniture requests are not available in this release.')

  const payload: Partial<RequirementFields> = { ...fields }
  if (!furnitureEnabled) {
    delete payload.existing_item_available
    delete payload.required_specialties
  }
  return payload
}
