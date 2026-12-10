export type GeminiRequest = (model: string) => Promise<Response>

type RetryOptions = {
  primaryModel: string
  fallbackModel?: string
  request: GeminiRequest
  sleep?: (milliseconds: number) => Promise<void>
  random?: () => number
  onRetry?: (model: string, retry: number, delayMs: number) => void
  onFallback?: (primaryModel: string, fallbackModel: string) => void
}

type GeminiResponse = { response: Response; model: string }

const MAX_RETRIES = 2
const INITIAL_BACKOFF_MS = 500

const sleep = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds))

async function requestWithRetries(
  model: string,
  request: GeminiRequest,
  wait: (milliseconds: number) => Promise<void>,
  random: () => number,
  onRetry?: RetryOptions['onRetry'],
): Promise<Response> {
  for (let retry = 0; ; retry++) {
    const response = await request(model)
    if (response.status !== 503 || retry >= MAX_RETRIES) return response

    const baseDelay = INITIAL_BACKOFF_MS * 2 ** retry
    const delayMs = baseDelay + Math.floor(random() * baseDelay)
    onRetry?.(model, retry + 1, delayMs)
    await response.body?.cancel()
    await wait(delayMs)
  }
}

export async function generateWithFallback({
  primaryModel,
  fallbackModel,
  request,
  sleep: wait = sleep,
  random = Math.random,
  onRetry,
  onFallback,
}: RetryOptions): Promise<GeminiResponse> {
  const primaryResponse = await requestWithRetries(primaryModel, request, wait, random, onRetry)
  if (primaryResponse.status !== 503 || !fallbackModel || fallbackModel === primaryModel) {
    return { response: primaryResponse, model: primaryModel }
  }

  onFallback?.(primaryModel, fallbackModel)
  const fallbackResponse = await requestWithRetries(fallbackModel, request, wait, random, onRetry)
  return { response: fallbackResponse, model: fallbackModel }
}
