const ALLOWED_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:'])

/**
 * Returns `url` only if it is an absolute http(s) address, normalised by the WHATWG URL parser
 * like `href`, so whitespace or control characters cannot smuggle in another scheme. Anything
 * else yields `undefined` and no link.
 */
export function safeExternalHref(url: string | null | undefined): string | undefined {
  if (!url) return undefined
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return undefined
  }
  return ALLOWED_PROTOCOLS.has(parsed.protocol) ? parsed.href : undefined
}
