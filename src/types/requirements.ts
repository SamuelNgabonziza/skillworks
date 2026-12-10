import type { RequestRow } from './app.ts'

export type RequirementFields = Pick<
  RequestRow,
  | 'request_type' | 'product_category' | 'product' | 'quantity' | 'dimensions' | 'colour' | 'intended_use'
  | 'required_materials' | 'material_preference' | 'budget_ugx' | 'budget_is_mandatory' | 'deadline'
  | 'special_requirements' | 'location_district' | 'existing_item_available' | 'required_specialties'
>
