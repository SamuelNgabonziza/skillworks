import type { RequirementFields } from '../types/requirements.ts'

export function remainingMissingInformation(missing: string[], form: RequirementFields) {
  const resolved: Array<[RegExp, boolean]> = [
    [/\b(quantity|how many|number of items)\b/i, form.quantity !== null],
    [/\b(dimension|size)\b/i, Boolean(form.dimensions)],
    [/\b(product|item)\b/i, Boolean(form.product)],
    [/\b(colou?r)\b/i, Boolean(form.colour)],
    [/\b(material preference|preference for materials)\b/i, form.material_preference !== 'no_preference'],
    [/\b(material type|materials?)\b/i, form.required_materials.length > 0],
    [/\b(budget|price range)\b/i, form.budget_ugx !== null],
    [/\b(deadline|due date|completion date)\b/i, Boolean(form.deadline)],
    [/\b(district|location)\b/i, Boolean(form.location_district)],
  ]
  return missing.filter((item) => {
    if (/\b(existing item|item availability|available for repair)\b/i.test(item))
      return !form.existing_item_available
    const match = resolved.find(([pattern]) => pattern.test(item))
    return match ? !match[1] : true
  })
}
