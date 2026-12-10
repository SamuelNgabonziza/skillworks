export function hasSupabaseConfig(url: string | undefined, anonKey: string | undefined): boolean {
  const normalizedUrl = url?.trim()
  const normalizedKey = anonKey?.trim()
  return Boolean(
    normalizedUrl &&
      normalizedKey &&
      !/^https?:\/\/your-project-ref(?:\.|\/|$)/i.test(normalizedUrl) &&
      !/^your-/i.test(normalizedKey),
  )
}
