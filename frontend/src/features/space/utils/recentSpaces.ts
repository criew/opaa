import { useSyncExternalStore } from 'react'

/**
 * Recently used space ids in `localStorage` for the entry point after login and the space menu;
 * readers match them against the spaces delivered to the account. Blocked or foreign storage
 * yields the empty list. Survives logout on purpose, unlike `resettableStores`.
 */

const STORAGE_KEY = 'opaa.spaces.recent'

/**
 * More spaces are remembered than the menu shows: if someone loses access to a remembered
 * space, the next one moves up instead of the list getting shorter.
 */
const MAX_REMEMBERED = 10

/** How many entries the space selection menu shows at most. */
export const MAX_RECENT_SPACES_IN_MENU = 5

const listeners = new Set<() => void>()

/**
 * Raw value and parsed result are cached: `useSyncExternalStore` needs a stable reference for
 * unchanged storage. The cache is compared against the actual storage content, so writes from
 * another tab take effect too.
 */
let cachedRaw: string | null = null
let cachedIds: string[] = []

function readSnapshot(): string[] {
  let raw: string | null
  try {
    raw = window.localStorage.getItem(STORAGE_KEY)
  } catch {
    raw = null
  }
  if (raw === cachedRaw) return cachedIds
  cachedRaw = raw
  cachedIds = parse(raw)
  return cachedIds
}

function parse(raw: string | null): string[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((entry): entry is string => typeof entry === 'string')
  } catch {
    return []
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The remembered identifiers, most recent first. Empty when nothing (usable) is stored. */
export function recentSpaceIds(): string[] {
  return readSnapshot()
}

/** The remembered identifiers as state; re-renders as soon as a space is used. */
export function useRecentSpaceIds(): string[] {
  return useSyncExternalStore(subscribe, readSnapshot, readSnapshot)
}

/** Remembers the use of a space; one already remembered moves to the front. */
export function rememberSpaceUse(spaceId: string): void {
  if (!spaceId) return
  const previous = readSnapshot()
  if (previous[0] === spaceId) return
  const next = [spaceId, ...previous.filter((id) => id !== spaceId)].slice(0, MAX_REMEMBERED)
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Blocked storage must not disturb the use; observers then read the unchanged state.
  }
  listeners.forEach((listener) => listener())
}

/**
 * The most recently used space from `spaces`, or `null` when none of the remembered ones is
 * among them. Matching against the delivered list is the whole access check; the fallback to
 * the personal space lies with the caller.
 */
export function lastUsedSpace<T extends { id: string }>(
  spaces: readonly T[],
  recentIds: readonly string[] = recentSpaceIds(),
): T | null {
  for (const id of recentIds) {
    const match = spaces.find((space) => space.id === id)
    if (match) return match
  }
  return null
}

/**
 * The spaces for the selection menu: the most recently used in order of use, then the others
 * in delivered order until `limit` is reached, so a first sign-in still sees a full menu.
 */
export function spacesByRecentUse<T extends { id: string }>(
  spaces: readonly T[],
  recentIds: readonly string[] = recentSpaceIds(),
  limit: number = MAX_RECENT_SPACES_IN_MENU,
): T[] {
  const recent = recentIds
    .map((id) => spaces.find((space) => space.id === id))
    .filter((space): space is T => space !== undefined)
  const rest = spaces.filter((space) => !recent.some((used) => used.id === space.id))
  return [...recent, ...rest].slice(0, limit)
}
