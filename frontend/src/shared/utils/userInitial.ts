interface InitialSource {
  displayName?: string | null
  email?: string | null
}

/**
 * The avatar letter. Trims first, as an IdP may deliver a blank displayName and `''[0]` would
 * throw.
 */
export function userInitial(user: InitialSource | null | undefined): string {
  const source = user?.displayName?.trim() || user?.email?.trim() || '?'
  // Spread iterates by code point: `source[0]` on a non-BMP first character (an emoji) would
  // return half a surrogate pair and render as �.
  return [...source][0].toUpperCase()
}
