/// <reference types="vite/client" />

export function isFurnitureFeatureEnabled(value: string | undefined): boolean {
  return value === 'true'
}

export const furnitureFeatureEnabled = isFurnitureFeatureEnabled(import.meta.env.VITE_FURNITURE_FEATURE_ENABLED)
