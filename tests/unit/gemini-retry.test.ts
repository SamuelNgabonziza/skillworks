import { describe, expect, it } from 'vitest'
import { generateWithFallback } from '../../supabase/functions/_shared/gemini.ts'

const primaryModel = 'gemini-3.5-flash-lite'
const fallbackModel = 'gemini-3.6-flash'

describe('Gemini transient failure handling', () => {
  it('retries only 503 responses with exponential backoff', async () => {
    const calls: string[] = []
    const delays: number[] = []
    const statuses = [503, 503, 200]

    const result = await generateWithFallback({
      primaryModel,
      fallbackModel,
      request: async (model) => {
        calls.push(model)
        return new Response('', { status: statuses.shift() })
      },
      sleep: async (milliseconds) => {
        delays.push(milliseconds)
      },
      random: () => 0,
    })

    expect(result.model).toBe(primaryModel)
    expect(result.response.status).toBe(200)
    expect(calls).toEqual([primaryModel, primaryModel, primaryModel])
    expect(delays).toEqual([500, 1000])
  })

  it('uses the fallback after primary 503 retries and retries fallback 503s', async () => {
    const calls: string[] = []
    const delays: number[] = []
    let fallbackCalls = 0
    const result = await generateWithFallback({
      primaryModel,
      fallbackModel,
      request: async (model) => {
        calls.push(model)
        if (model === primaryModel) return new Response('', { status: 503 })
        fallbackCalls++
        return new Response('', { status: fallbackCalls === 1 ? 503 : 200 })
      },
      sleep: async (milliseconds) => {
        delays.push(milliseconds)
      },
      random: () => 0,
    })

    expect(result.model).toBe(fallbackModel)
    expect(result.response.status).toBe(200)
    expect(calls).toEqual([primaryModel, primaryModel, primaryModel, fallbackModel, fallbackModel])
    expect(delays).toEqual([500, 1000, 500])
  })

  it('does not retry or fall back for non-503 errors', async () => {
    const calls: string[] = []
    const result = await generateWithFallback({
      primaryModel,
      fallbackModel,
      request: async (model) => {
        calls.push(model)
        return new Response('', { status: 429 })
      },
      sleep: async () => {
        throw new Error('Unexpected retry')
      },
    })

    expect(result.model).toBe(primaryModel)
    expect(result.response.status).toBe(429)
    expect(calls).toEqual([primaryModel])
  })

  it('bounds retries for both models when each remains unavailable', async () => {
    const calls: string[] = []
    const delays: number[] = []
    const result = await generateWithFallback({
      primaryModel,
      fallbackModel,
      request: async (model) => {
        calls.push(model)
        return new Response('', { status: 503 })
      },
      sleep: async (milliseconds) => {
        delays.push(milliseconds)
      },
      random: () => 0,
    })

    expect(result.model).toBe(fallbackModel)
    expect(result.response.status).toBe(503)
    expect(calls).toEqual([primaryModel, primaryModel, primaryModel, fallbackModel, fallbackModel, fallbackModel])
    expect(delays).toEqual([500, 1000, 500, 1000])
  })
})
