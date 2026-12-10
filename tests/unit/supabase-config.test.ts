import { describe, expect, it } from 'vitest'
import { hasSupabaseConfig } from '../../src/services/supabaseConfig.ts'

describe('Supabase configuration', () => {
  it('rejects missing and example placeholder values', () => {
    expect(hasSupabaseConfig(undefined, undefined)).toBe(false)
    expect(hasSupabaseConfig('https://your-project-ref.supabase.co', 'your-anon-or-publishable-key')).toBe(false)
    expect(hasSupabaseConfig('https://pnppdridnghzakkmebzw.supabase.co', 'your-anon-or-publishable-key')).toBe(false)
  })

  it('accepts a project URL and non-placeholder anon key', () => {
    expect(hasSupabaseConfig('https://pnppdridnghzakkmebzw.supabase.co', 'configured-anon-key')).toBe(true)
  })
})
