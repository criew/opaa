import type { CatalogEntryResponse } from '@/shared/api/types'

function entryKey(entry: CatalogEntryResponse): string {
  return `${entry.assetType}:${entry.assetId}`
}

/** `next` after `shown`, without an entry `shown` already holds. */
export function appendNewEntries(
  shown: CatalogEntryResponse[],
  next: CatalogEntryResponse[],
): CatalogEntryResponse[] {
  const keys = new Set(shown.map(entryKey))
  return [...shown, ...next.filter((entry) => !keys.has(entryKey(entry)))]
}

/**
 * The pages "Weitere laden" fetches after `shownPage`. After a favorite toggle the server order
 * shifted, so everything shown is fetched again plus one page, avoiding repeats and gaps.
 */
export function pagesForMore(
  shownPage: number,
  reorderedSinceLoad: boolean,
): { from: number; through: number } {
  const next = shownPage + 1
  return reorderedSinceLoad ? { from: 0, through: next } : { from: next, through: next }
}
