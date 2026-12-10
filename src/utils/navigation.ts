import type { UserRole } from '../types/app.ts'

export type RequestType = 'production' | 'repair'

export function newRequestPath(type: RequestType = 'production', category?: string): string {
  const params = new URLSearchParams({ type })
  if (category) params.set('category', category)
  return `/app/requests/new?${params.toString()}`
}

export function registrationPath(role: UserRole, next?: string): string {
  const params = new URLSearchParams({ role })
  if (next) params.set('next', safeAppDestination(next))
  return `/register?${params.toString()}`
}

export function signInPath(next?: string | null): string {
  if (!next) return '/signin'
  const params = new URLSearchParams({ next: safeAppDestination(next) })
  return `/signin?${params.toString()}`
}

export function safeAppDestination(value: string | null): string {
  if (!value) return '/app'
  try {
    const destination = new URL(value, 'https://skillworks.invalid')
    if (
      destination.origin !== 'https://skillworks.invalid' ||
      (destination.pathname !== '/app' && !destination.pathname.startsWith('/app/'))
    ) return '/app'
    return `${destination.pathname}${destination.search}${destination.hash}`
  } catch {
    return '/app'
  }
}
