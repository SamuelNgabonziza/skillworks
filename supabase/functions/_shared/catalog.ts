export const PRODUCT_CATEGORIES = ['bags', 'clothing', 'accessories', 'home_textiles', 'furniture'] as const
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number]

export const PRODUCT_CATEGORY_LABELS: Record<ProductCategory, string> = {
  bags: 'Bags',
  clothing: 'Clothing',
  accessories: 'Accessories',
  home_textiles: 'Home textiles',
  furniture: 'Furniture',
}

export const FURNITURE_SPECIALTIES = [
  'carpentry',
  'furniture_manufacturing',
  'furniture_restoration',
  'upholstery',
  'woodworking',
  'finishing',
] as const

export type FurnitureSpecialty = (typeof FURNITURE_SPECIALTIES)[number]

export const FURNITURE_SPECIALTY_LABELS: Record<FurnitureSpecialty, string> = {
  carpentry: 'Carpentry',
  furniture_manufacturing: 'Furniture manufacturing',
  furniture_restoration: 'Furniture restoration',
  upholstery: 'Upholstery',
  woodworking: 'Woodworking',
  finishing: 'Wood finishing',
}
