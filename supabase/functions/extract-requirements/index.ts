// Extracts structured requirements from a customer's request with Gemini (server-side only).
// The output is validated before being saved; on any failure the customer can enter details manually.
import { buildUserPrompt, GEMINI_RESPONSE_SCHEMA, parseGeminiText, SYSTEM_INSTRUCTION } from '../_shared/extraction.ts'
import { authenticate, corsHeaders, json, readRequestId, todayIso } from '../_shared/http.ts'

const MODEL = Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.5-flash'
const HOURLY_LIMIT = 20
const UNAVAILABLE = 'AI extraction is unavailable right now. Please enter the details manually.'

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const auth = await authenticate(req)
  if (auth instanceof Response) return auth
  const requestId = await readRequestId(req)
  if (!requestId) return json({ error: 'request_id is required' }, 400)

  const { data: request } = await auth.user.from('requests').select('*').eq('id', requestId).maybeSingle()
  if (!request || request.customer_id !== auth.userId) return json({ error: 'Request not found' }, 404)
  if (!['draft', 'open'].includes(request.status)) return json({ error: 'This request can no longer be edited' }, 409)

  // Record the attempt before counting, so overlapping calls cannot all pass the quota check.
  const { data: attempt, error: logError } = await auth.admin.from('ai_requests_log').insert({ user_id: auth.userId, succeeded: false }).select('id').single()
  if (logError || !attempt) return json({ error: UNAVAILABLE }, 503)
  const since = new Date(Date.now() - 3_600_000).toISOString()
  const { count } = await auth.admin.from('ai_requests_log').select('id', { count: 'exact', head: true }).eq('user_id', auth.userId).gte('created_at', since)
  if ((count ?? 0) > HOURLY_LIMIT) {
    // A denied attempt never reaches Gemini, so it must not occupy quota.
    await auth.admin.from('ai_requests_log').delete().eq('id', attempt.id)
    return json({ error: 'AI request limit reached. Please try later or enter details manually.' }, 429)
  }

  const apiKey = Deno.env.get('GEMINI_API_KEY')
  if (!apiKey) return json({ error: UNAVAILABLE }, 503)

  const fail = async (status: number, message: string) => {
    await auth.admin.from('requests').update({ ai_status: 'failed' }).eq('id', requestId)
    return json({ error: message }, status)
  }

  const parts: unknown[] = []
  if (request.reference_image_path) {
    if (!request.reference_image_path.startsWith(`${auth.userId}/`)) return json({ error: 'Invalid image path' }, 400)
    const { data: blob } = await auth.admin.storage.from('request-images').download(request.reference_image_path)
    if (blob && blob.size <= 5 * 1024 * 1024) {
      parts.push({ inline_data: { mime_type: blob.type || 'image/jpeg', data: toBase64(new Uint8Array(await blob.arrayBuffer())) } })
    }
  }
  parts.push({
    text: buildUserPrompt({
      title: request.title,
      description: request.raw_description,
      requestType: request.request_type,
      todayIso: todayIso(),
      hasImage: parts.length > 0,
    }),
  })

  let output: string
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
        contents: [{ role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: GEMINI_RESPONSE_SCHEMA, temperature: 0 },
      }),
    })
    if (!res.ok) {
      console.error('Gemini error', res.status, (await res.text()).slice(0, 300))
      return await fail(502, UNAVAILABLE)
    }
    const body = await res.json()
    output = body?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? ''
  } catch (error) {
    console.error('Gemini request failed', error instanceof Error ? error.message : error)
    return await fail(502, UNAVAILABLE)
  }

  const parsed = parseGeminiText(output, todayIso())
  if (!parsed.ok) {
    console.error('Gemini validation failed', parsed.error)
    return await fail(502, `${parsed.error}. Please enter the details manually.`)
  }

  const { data: updated, error } = await auth.admin
    .from('requests')
    .update({ ...parsed.value, ai_status: 'succeeded', ai_model: MODEL, ai_extraction: parsed.value })
    .eq('id', requestId)
    .select()
    .single()
  if (error) return await fail(409, 'Requirements could not be updated (quotations may already exist).')
  await auth.admin.from('ai_requests_log').update({ succeeded: true }).eq('id', attempt.id)
  return json({ request: updated })
})
