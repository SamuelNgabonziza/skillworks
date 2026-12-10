import { describe, expect, it } from 'vitest'
import { remainingMissingInformation } from '../../src/domain/requestReview.ts'
import type { RequirementFields } from '../../src/types/requirements.ts'

const requirements: RequirementFields = {
  request_type: 'production',
  product_category: 'bags',
  product: 'tote bag',
  quantity: 4,
  dimensions: null,
  colour: null,
  intended_use: null,
  required_materials: ['canvas'],
  material_preference: 'prefer_recovered',
  budget_ugx: null,
  budget_is_mandatory: false,
  deadline: '2027-01-15',
  special_requirements: null,
  location_district: 'Kampala',
  existing_item_available: false,
  required_specialties: [],
}

describe('request review missing information', () => {
  it('clears warnings for fields now provided while preserving unresolved and unrecognized details', () => {
    expect(remainingMissingInformation([
      'Quantity is missing',
      'Material preference',
      'Please add a budget',
      'Deadline needed',
      'District is unknown',
      'Confirm the existing item is available for repair',
      'Confirm delivery access',
    ], requirements)).toEqual([
      'Please add a budget',
      'Confirm the existing item is available for repair',
      'Confirm delivery access',
    ])
  })

  it('keeps recognized warnings while their corresponding fields remain empty', () => {
    expect(remainingMissingInformation(['Colour needed', 'Dimension not provided'], requirements)).toEqual([
      'Colour needed',
      'Dimension not provided',
    ])
  })
})
