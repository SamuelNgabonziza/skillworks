import { describe, expect, it } from 'vitest'
import { GeminiUnavailableError, generateWithFallback } from '../../supabase/functions/_shared/gemini.ts'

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

  it('switches to the fallback without retrying when the primary times out', async () => {
    const calls: string[] = []
    const timeouts: number[] = []
    const result = await generateWithFallback({
      primaryModel,
      fallbackModel,
      request: async (model, signal) => {
        calls.push(model)
        timeouts.push(signal.aborted ? 0 : 1)
        if (model === primaryModel) throw new DOMException('Signal timed out.', 'TimeoutError')
        return new Response('', { status: 200 })
      },
      sleep: async () => {
        throw new Error('Unexpected retry')
      },
    })

    expect(result.model).toBe(fallbackModel)
    expect(result.response.status).toBe(200)
    expect(calls).toEqual([primaryModel, fallbackModel])
    expect(timeouts).toEqual([1, 1])
  })

  it('throws GeminiUnavailableError when every model times out or is unreachable', async () => {
    const calls: string[] = []
    const attempt = generateWithFallback({
      primaryModel,
      fallbackModel,
      request: async (model) => {
        calls.push(model)
        throw model === primaryModel ? new DOMException('Signal timed out.', 'TimeoutError') : new TypeError('fetch failed')
      },
    })

    await expect(attempt).rejects.toBeInstanceOf(GeminiUnavailableError)
    expect(calls).toEqual([primaryModel, fallbackModel])
  })

  it('keeps every attempt and retry within the total time budget', async () => {
    let clock = 0
    const calls: string[] = []
    const attempt = generateWithFallback({
      primaryModel,
      fallbackModel,
      budgetMs: 10_000,
      attemptTimeoutMs: 6_000,
      now: () => clock,
      request: async (model) => {
        calls.push(model)
        clock += 6_000
        throw new DOMException('Signal timed out.', 'TimeoutError')
      },
      sleep: async (milliseconds) => {
        clock += milliseconds
      },
    })

    await expect(attempt).rejects.toBeInstanceOf(GeminiUnavailableError)
    expect(calls).toEqual([primaryModel, fallbackModel])
    expect(clock).toBeLessThanOrEqual(12_000)
  })

  it('stops retrying 503s once the budget cannot cover another attempt', async () => {
    let clock = 0
    const calls: string[] = []
    await expect(
      generateWithFallback({
        primaryModel,
        fallbackModel,
        budgetMs: 2_000,
        now: () => clock,
        random: () => 0,
        request: async (model) => {
          calls.push(model)
          clock += 400
          return new Response('', { status: 503 })
        },
        sleep: async (milliseconds) => {
          clock += milliseconds
        },
      }),
    ).rejects.toBeInstanceOf(GeminiUnavailableError)
    expect(calls).toEqual([primaryModel, primaryModel])
    expect(clock).toBeLessThanOrEqual(2_000)
  })

  it('switches to the fallback when the primary sends headers but its body stalls', async () => {
    const calls: string[] = []
    const result = await generateWithFallback({
      primaryModel,
      fallbackModel,
      request: async (model) => {
        calls.push(model)
        if (model === fallbackModel) return new Response('{"ok":true}', { status: 200 })
        const stalled = new ReadableStream({
          start(controller) {
            controller.error(new DOMException('Signal timed out.', 'TimeoutError'))
          },
        })
        return new Response(stalled, { status: 200 })
      },
    })

    expect(calls).toEqual([primaryModel, fallbackModel])
    expect(result.model).toBe(fallbackModel)
    expect(await result.response.json()).toEqual({ ok: true })
  })
})
