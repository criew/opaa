/**
 * The text an image of an answer is shown as instead of being loaded - in the chat, in the HTML of
 * a copy and in every copied or exported Markdown. The address follows it separately.
 */
export function blockedImageText(alt: string | null | undefined): string {
  return `[Bild: ${alt?.trim() || 'ohne Beschreibung'}]`
}

/**
 * Whether a link may be clickable: only http(s) with exactly the app's own or an allowed origin,
 * no subdomain or suffix match; relative links resolve first. Everything else is text with its
 * full address.
 */
export function isAllowedLinkTarget(
  href: string | undefined,
  pageHref: string,
  allowedOrigins: readonly string[],
): boolean {
  if (!href) {
    return false
  }
  let url: URL
  let page: URL
  try {
    page = new URL(pageHref)
    url = new URL(href, page)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return false
  }
  return url.origin === page.origin || allowedOrigins.includes(url.origin)
}
