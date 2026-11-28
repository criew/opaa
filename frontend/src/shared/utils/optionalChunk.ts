let loading = 0

/** True while an optional chunk is being loaded through {@link loadOptionalChunk}. */
export function isOptionalChunkLoading(): boolean {
  return loading > 0
}

/**
 * Loads an optional chunk that has a fallback. Meanwhile the reload on a missing chunk
 * (app/preloadErrorReload) stays off: the import rejects and the caller falls back instead.
 */
export async function loadOptionalChunk<T>(load: () => Promise<T>): Promise<T> {
  loading += 1
  try {
    return await load()
  } finally {
    loading -= 1
  }
}
