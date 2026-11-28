import type { ChatUpdateRequest, MetadataFilter } from '@/shared/api/types'
import { updateChat } from '../api/chatApi'
import { isEmptyMetadataFilter } from '../api/queryApi'
import { currentSessionEpoch, isStaleSessionEpoch } from '@/shared/session/sessionEpoch'
import type { ChatState } from './chatStore'
import { errorMessage } from '@/shared/utils/errorMessage'

// Guards applyScopeChange's failure handler: a PATCH for chat A still in flight after switching
// to chat B must not roll chat B back.
let settingsUpdateSequence = 0

// Serializes settings PATCHes per chat as a promise chain, so the server applies them in click
// order rather than network order.
export const settingsUpdateChains = new Map<string, Promise<void>>()

// The last server-confirmed useKnowledge/referencedLibraryIds per chat: the rollback base after a
// failed PATCH. Must survive a chain settling; an earlier queued change's local snapshot may
// already be stale.
export const confirmedSettingsByChatId = new Map<string, ConfirmedSettings>()

/** The server-confirmed chat settings the chip bar and the filter mirror. */
interface ConfirmedSettings {
  scope: SearchScope
  referencedLibraryIds: string[]
  metadataFilter: MetadataFilter | null
}

// Per-chat counter bumped whenever a settings change starts. loadChat compares it before and after
// its GET: if it changed, that change's handler, not the stale GET, decides scope and
// referencedLibraryIds. Never deleted while the chat exists, unlike settingsUpdateChains.
export const settingsChangeSequenceByChatId = new Map<string, number>()

/** Clears both module-level settings-persistence maps (logout, tests). */
export function clearSettingsPersistenceCache(): void {
  settingsUpdateChains.clear()
  confirmedSettingsByChatId.clear()
  settingsChangeSequenceByChatId.clear()
}

/** Test-only accessor for confirmedSettingsByChatId. */
export function getConfirmedSettingsForTesting(chatId: string): ConfirmedSettings | undefined {
  return confirmedSettingsByChatId.get(chatId)
}

/**
 * Normalizes a filter for state and comparison - an object without any condition is no
 * filter (null), and the type list is sorted so two equal filters compare equal.
 */
export function normalizeMetadataFilter(
  filter: MetadataFilter | null | undefined,
): MetadataFilter | null {
  if (isEmptyMetadataFilter(filter)) return null
  const documentTypes = [...(filter?.documentTypes ?? [])].sort()
  const libraryFields = (filter?.libraryFields ?? [])
    .map(normalizeCondition)
    .sort(byKey((condition) => `${condition.libraryId}:${condition.fieldKey}`))
  const formatFields = (filter?.formatFields ?? [])
    .map(normalizeCondition)
    .sort(byKey((condition) => condition.fieldKey))
  return {
    ...(documentTypes.length > 0 ? { documentTypes } : {}),
    ...(filter?.documentDateFrom ? { documentDateFrom: filter.documentDateFrom } : {}),
    ...(filter?.documentDateTo ? { documentDateTo: filter.documentDateTo } : {}),
    ...(libraryFields.length > 0 ? { libraryFields } : {}),
    ...(formatFields.length > 0 ? { formatFields } : {}),
  }
}

/** One condition without its null members and with sorted lists, for a stable comparison. */
function normalizeCondition<T extends object>(condition: T): T {
  return Object.fromEntries(
    Object.entries(condition)
      .filter(([, value]) => value !== null && value !== undefined)
      .map(([key, value]) => [key, Array.isArray(value) ? [...value].sort() : value]),
  ) as T
}

function byKey<T>(key: (item: T) => string) {
  return (a: T, b: T) => key(a).localeCompare(key(b))
}

export function sameMetadataFilter(a: MetadataFilter | null, b: MetadataFilter | null): boolean {
  return JSON.stringify(normalizeMetadataFilter(a)) === JSON.stringify(normalizeMetadataFilter(b))
}

// The chip bar is the only search-scope control: 'all' is the @Space-Wissen chip
// (useKnowledge=true), 'libraries' the concrete-library chips (useKnowledge=false +
// referencedLibraryIds), 'none' an emptied bar.
export type SearchScope = 'all' | 'libraries' | 'none'

/**
 * Applies a scope change locally and persists it via the per-chat PATCH chain; on failure rolls
 * back to the last confirmed settings and sets `error`. Both scope fields always go together.
 */
export function applyScopeChange(
  get: () => ChatState,
  set: (partial: Partial<ChatState>) => void,
  nextScope: SearchScope,
  nextReferencedLibraryIds: string[],
): void {
  applySettingsChange(
    get,
    set,
    {
      scope: nextScope,
      referencedLibraryIds: nextReferencedLibraryIds,
      metadataFilter: get().metadataFilter,
    },
    {
      useKnowledge: nextScope === 'all',
      referencedLibraryIds: nextScope === 'libraries' ? nextReferencedLibraryIds : [],
    },
  )
}

/**
 * The shared persistence path of every chat setting, scope and filter alike: `next`
 * is the full local settings state applied optimistically and confirmed on success, `patch` only
 * what this change sends - a scope change leaves the filter untouched and vice versa.
 */
export function applySettingsChange(
  get: () => ChatState,
  set: (partial: Partial<ChatState>) => void,
  next: ConfirmedSettings,
  patch: ChatUpdateRequest,
): void {
  // Checked in the failure handler once the possibly stale PATCH response arrives.
  const requestChatId = get().chatId
  const requestId = ++settingsUpdateSequence
  // A logout clears confirmedSettingsByChatId; a PATCH resolving afterwards must not repopulate it.
  const sessionEpoch = currentSessionEpoch()

  set({ ...next })

  const chatId = requestChatId
  if (!chatId) return

  // Bumped before queueing, so a loadChat GET already in flight defers to this change.
  settingsChangeSequenceByChatId.set(chatId, (settingsChangeSequenceByChatId.get(chatId) ?? 0) + 1)

  // `.catch(() => undefined)` keeps the chain alive across an earlier PATCH's failure.
  const previousChainTail = settingsUpdateChains.get(chatId) ?? Promise.resolve()
  const promise: Promise<void> = previousChainTail
    .catch(() => undefined)
    .then(() => updateChat(chatId, patch))
    .then(
      () => {
        // A logout in the meantime cleared confirmedSettingsByChatId; do not resurrect it.
        if (isStaleSessionEpoch(sessionEpoch)) return
        // This request's settings are now the server's own record - the rollback base for any
        // *later* PATCH on this chat that fails.
        confirmedSettingsByChatId.set(chatId, { ...next })
        // A late success is the most authoritative state and overrides a racing loadChat's stale
        // snapshot - but only for the chat it was made for and only as its latest change.
        if (get().chatId !== requestChatId) return
        if (requestId !== settingsUpdateSequence) return
        set({ ...next })
      },
      (err: unknown) => {
        // A stale failure must not roll back a chat the user has since navigated away from.
        if (get().chatId !== requestChatId) return
        // Only the most recently requested change may roll back: the last action wins, not the
        // last response.
        if (requestId !== settingsUpdateSequence) return
        const message = errorMessage(err, 'Änderung konnte nicht gespeichert werden')
        // Rolls back to the last server-confirmed state, not the possibly stale local snapshot.
        const rollback: ConfirmedSettings = confirmedSettingsByChatId.get(chatId) ?? {
          scope: 'all',
          referencedLibraryIds: [],
          metadataFilter: null,
        }
        set({ ...rollback, error: message })
      },
    )

  settingsUpdateChains.set(chatId, promise)
  set({ pendingSettingsUpdate: promise })
  void promise.finally(() => {
    if (get().pendingSettingsUpdate === promise) {
      set({ pendingSettingsUpdate: null })
    }
    // Drop the chain entry only while it is still the tail, or a newer call's entry is lost.
    // confirmedSettingsByChatId deliberately survives.
    if (settingsUpdateChains.get(chatId) === promise) {
      settingsUpdateChains.delete(chatId)
    }
  })
}
