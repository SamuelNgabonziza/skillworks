export type GeminiRequest = (model: string, signal: AbortSignal) => Promise<Response>

type RetryOptions = {
  primaryModel: string
  fallbackModel?: string
  request: GeminiRequest
  /** Longest a single Gemini call may take before it counts as unavailable. */
  attemptTimeoutMs?: number
  /** Total time for every attempt, so the customer can switch to manual entry promptly. */
  budgetMs?: number
  now?: () => number
  sleep?: (milliseconds: number) => Promise<void>
  random?: () => number
  onRetry?: (model: string, retry: number, delayMs: number) => void
  onFallback?: (primaryModel: string, fallbackModel: string) => void
}

type GeminiResponse = { response: Response; model: string }

/** Gemini did not answer in time or could not be reached; safe to treat as temporary. */
export class GeminiUnavailableError extends Error {
  readonly model: string
  constructor(message: string, model: string) {
    super(message)
    this.model = model
    this.name = 'GeminiUnavailableError'
  }
}

const MAX_RETRIES = 2
const INITIAL_BACKOFF_MS = 500
const ATTEMPT_TIMEOUT_MS = 15_000
const BUDGET_MS = 30_000
const MIN_ATTEMPT_MS = 1_000

const sleep = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds))

type Attempt = { response: Response } | { error: GeminiUnavailableError }

async function requestWithRetries(
  model: string,
  options: Required<Pick<RetryOptions, 'request' | 'attemptTimeoutMs' | 'now' | 'sleep' | 'random'>> & Pick<RetryOptions, 'onRetry'>,
  deadline: number,
): Promise<Attempt> {
  for (let retry = 0; ; retry++) {
    const remaining = deadline - options.now()
    if (remaining < MIN_ATTEMPT_MS) return { error: new GeminiUnavailableError('Gemini time budget exhausted', model) }
    let response: Response
    try {
      const raw = await options.request(model, AbortSignal.timeout(Math.min(options.attemptTimeoutMs, remaining)))
      // Read the body inside the attempt so a stalled body also counts as a timeout for this model.
      response = new Response(await raw.text(), { status: raw.status, statusText: raw.statusText, headers: raw.headers })
    } catch (error) {
      // A hung or unreachable model is not retried; the fallback model gets the remaining time instead.
      return { error: new GeminiUnavailableError(error instanceof Error ? error.message : String(error), model) }
    }
    if (response.status !== 503 || retry >= MAX_RETRIES) return { response }

    const baseDelay = INITIAL_BACKOFF_MS * 2 ** retry
    const delayMs = baseDelay + Math.floor(options.random() * baseDelay)
    if (options.now() + delayMs + MIN_ATTEMPT_MS > deadline) return { response }
    options.onRetry?.(model, retry + 1, delayMs)
    await options.sleep(delayMs)
  }
}

/**
 * Calls Gemini, retrying 503s with backoff and switching to the fallback model when the primary
 * stays overloaded, times out or cannot be reached. Throws GeminiUnavailableError when no model answered.
 */
export async function generateWithFallback({
  primaryModel,
  fallbackModel,
  request,
  attemptTimeoutMs = ATTEMPT_TIMEOUT_MS,
  budgetMs = BUDGET_MS,
  now = Date.now,
  sleep: wait = sleep,
  random = Math.random,
  onRetry,
  onFallback,
}: RetryOptions): Promise<GeminiResponse> {
  const options = { request, attemptTimeoutMs, now, sleep: wait, random, onRetry }
  const deadline = now() + budgetMs
  const primary = await requestWithRetries(primaryModel, options, deadline)
  const primaryTransient = 'error' in primary || primary.response.status === 503
  if (!primaryTransient || !fallbackModel || fallbackModel === primaryModel) {
    if ('error' in primary) throw primary.error
    return { response: primary.response, model: primaryModel }
  }

  onFallback?.(primaryModel, fallbackModel)
  const fallback = await requestWithRetries(fallbackModel, options, deadline)
  if ('error' in fallback) throw fallback.error
  return { response: fallback.response, model: fallbackModel }
}
