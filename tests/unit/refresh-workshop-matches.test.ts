import { describe, expect, it, vi } from 'vitest'

const invoke = vi.fn()
vi.mock('../../src/services/supabase.ts', () => ({ supabase: { functions: { invoke } } }))
const { refreshWorkshopMatches } = await import('../../src/services/api.ts')

describe('refreshWorkshopMatches', () => {
  it('runs one refresh at a time and coalesces saves made meanwhile into a single follow-up', async () => {
    const pending: (() => void)[] = []
    invoke.mockImplementation(() => new Promise((resolve) => pending.push(() => resolve({ data: {}, error: null }))))

    const first = refreshWorkshopMatches()
    void refreshWorkshopMatches()
    void refreshWorkshopMatches()
    expect(invoke).toHaveBeenCalledTimes(1)

    pending.shift()!()
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledTimes(2))
    pending.shift()!()
    await first
    expect(invoke).toHaveBeenCalledTimes(2)
  })

  it('never throws when the function is unavailable', async () => {
    invoke.mockReset().mockResolvedValue({ data: null, error: new Error('down') })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await expect(refreshWorkshopMatches()).resolves.toBeUndefined()
  })
})
