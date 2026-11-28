import { getChat } from '../api/chatApi'
import { useChatListStore } from './chatListStore'
import type { ChatState } from './chatState'

// The backend generates the LLM title asynchronously after the answer. One delayed best-effort
// reload after a first turn picks it up; otherwise the fallback title stays.
const TITLE_RELOAD_DELAY_MS = 2500

// A chat renamed by hand is excluded from the delayed reload for the session, which would
// otherwise display the generated title if the rename's PATCH was still in flight.
// chatListStore#renameChat marks it.
export const manuallyRenamedChatIds = new Set<string>()

export function markChatManuallyRenamed(chatId: string): void {
  manuallyRenamedChatIds.add(chatId)
}

/** Test seam: the marks are module state and would otherwise leak between test cases. */
export function clearManualRenameMarks(): void {
  manuallyRenamedChatIds.clear()
}

export function scheduleTitleReload(
  get: () => ChatState,
  set: (partial: Partial<ChatState>) => void,
  chatId: string,
  spaceId: string | null,
): void {
  setTimeout(() => {
    // The user may have navigated to a different chat by the time this fires - applying a reload
    // for a chat that is no longer active would silently resurrect stale state.
    if (get().chatId !== chatId || manuallyRenamedChatIds.has(chatId)) return
    getChat(chatId)
      .then((detail) => {
        if (get().chatId !== chatId || manuallyRenamedChatIds.has(chatId)) return
        set({ title: detail.title ?? null })
        if (spaceId) {
          useChatListStore.getState().updateChatTitle(spaceId, chatId, detail.title ?? null)
        }
      })
      .catch(() => {
        // Best-effort refresh only - the fallback title already shown is left as is.
      })
  }, TITLE_RELOAD_DELAY_MS)
}
