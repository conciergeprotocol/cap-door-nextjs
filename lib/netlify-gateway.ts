// The AI SDK treats a custom base URL as the versioned prefix: Anthropic calls
// {base}/messages and Gemini calls {base}/models. Netlify injects the host
// without that version, and its own REST examples add it.

export function versionedBase(url: string | undefined, version: 'v1' | 'v1beta'): string | undefined {
  if (!url) return undefined
  const trimmed = url.trim().replace(/\/+$/, '')
  if (!trimmed) return undefined
  return trimmed.endsWith(`/${version}`) ? trimmed : `${trimmed}/${version}`
}

export function modelSetupReply(detail: string): string {
  const clean = detail
    .replace(/\b(?:sk-|key-|Bearer\s+)[A-Za-z0-9._-]{8,}/gi, '[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240)
  const cause = clean ? ` Provider said: ${clean}` : ''
  return `The model is not set up. On Vercel, add credits to AI Gateway. On Netlify, use a credit-based plan with AI Features on, and do not set ANTHROPIC_API_KEY yourself.${cause}`
}
