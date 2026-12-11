import { describe, expect, it } from 'vitest'
import { errorMessage } from '../../src/services/supabase.ts'

describe('authentication errors', () => {
  it('shows clear confirmation and credential guidance', () => {
    expect(errorMessage({ message: 'Email not confirmed' })).toBe('Confirm your email address before signing in.')
    expect(errorMessage({ message: 'Invalid login credentials' })).toBe('The email or password is incorrect.')
  })

  it('shows clear duplicate-account and recovery guidance', () => {
    expect(errorMessage({ message: 'User already registered' })).toContain('Sign in or reset your password')
    expect(errorMessage({ message: 'Too many requests' })).toContain('Too many attempts')
  })
})
