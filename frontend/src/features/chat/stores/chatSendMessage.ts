import type { ChatMessage } from '../types/chat'
import type { ChatAttachmentRef } from '@/shared/api/types'
import { createChat } from '../api/chatApi'
import { streamQuery } from '../api/queryStream'
import { useChatListStore } from './chatListStore'
import { notify } from '@/shared/stores/notificationStore'
import { currentSessionEpoch, isStaleSessionEpoch } from '@/shared/session/sessionEpoch'
import { confirmedSettingsByChatId, settingsUpdateChains } from './chatSettingsPersistence'
import { visibleNoteItems } from './chatNoteRemovals'
import { scheduleTitleReload } from './chatTitleReload'
import { reloadChatTurns } from './chatDetail'
import {
  DRAFT_RESTORED_NOTE,
  DRAFT_RESTORED_WITHOUT_AGENT_NOTE,
  DRAFT_RESTORED_WITHOUT_PROMPT_NOTE,
  INVALID_QUESTION_MESSAGE,
  isAgentNotAvailable,
  isPromptNotUsable,
  isQuestionViolation,
  parkRefused,
  parkedRefusalsByChatId,
  parkedRefusalsByNewChatSpaceId,
  isShutdownNotice,
  responseStatus,
} from './chatRefusals'
import {
  currentChatLoadSequence,
  inFlightSends,
  isNewChatViewOf,
  isViewAwaitingAnswer,
  persistedUserTurnsByChatId,
  recordCompletedTurn,
} from './chatTurnTracking'
import type { InFlightSend } from './chatTurnTracking'
import type { ChatGet, ChatSet, RefusedQuestion } from './chatState'
import { errorMessage } from '@/shared/utils/errorMessage'

export const ANSWER_CANCELLED_NOTE = 'Antwort abgebrochen. Die Frage steht wieder im Eingabefeld.'

function generateId(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`
}

/** The store's `sendMessage`; see {@link ChatState.sendMessage} for its contract. */
export async function sendChatMessage(
  get: ChatGet,
  set: ChatSet,
  question: string,
  usedPrompt?: { id: string; title: string },
  attachments: ChatAttachmentRef[] = [],
  agent?: { id: string; name: string },
): Promise<RefusedQuestion | void> {
  // Checked before every set() after an await: a logout (resetAllStores) in the meantime bumps
  // the epoch and the stale write-back is skipped.
  const sessionEpoch = currentSessionEpoch()

  // Captured before the optimistic user message is pushed. Only a first turn triggers the
  // backend's async title generation and thus the delayed reload.
  const isFirstTurn = get().messages.length === 0

  // The chat this question is answered in, compared again after every await: the active chat, or
  // the one its implicit creation produced. Until that id exists, the view is identified by
  // chatLoadSequence.
  const sendingChatId = get().chatId
  const sendingSpaceId = get().spaceId
  const archivedWhenSent = sendingChatId !== null && get().archivedAt !== null
  const send: InFlightSend = {
    chatId: sendingChatId,
    loadSequence: currentChatLoadSequence(),
    userMessage: {
      id: generateId(),
      role: 'user',
      content: question,
      ...(usedPrompt ? { usedPromptTitle: usedPrompt.title } : {}),
      ...(attachments.length > 0 ? { attachments } : {}),
      ...(agent ? { agentName: agent.name } : {}),
      timestamp: new Date(),
    },
    persistedUserTurnsBefore: sendingChatId
      ? (persistedUserTurnsByChatId.get(sendingChatId) ?? 0)
      : 0,
    persisted: false,
  }
  // The person looks at this question's chat, possibly reloaded since it was sent.
  const isTargetChatShown = () =>
    send.chatId !== null
      ? get().chatId === send.chatId
      : get().chatId === null && isNewChatViewOf(send)
  // The person still looks at the very view the question was sent from.
  const isSendingViewShown = () =>
    isTargetChatShown() && currentChatLoadSequence() === send.loadSequence

  const answerAbort = new AbortController()
  send.abort = () => answerAbort.abort()
  inFlightSends.add(send)
  set((state) => ({
    messages: [...state.messages, send.userMessage],
    isLoading: true,
    error: null,
  }))

  // A 4xx means the question was not persisted: it is handed back instead of lost.
  // A stream the instance ended on shutdown kept nothing either: the question goes back as well.
  const classifyRefusal = (
    failure: unknown,
  ): { reason: string; note: string; agentRefused: boolean } | null => {
    const status = responseStatus(failure)
    if (status === null || ((status < 400 || status >= 500) && !isShutdownNotice(failure)))
      return null
    const message = errorMessage(failure, 'Ein unerwarteter Fehler ist aufgetreten')
    const promptNotUsable = usedPrompt !== undefined && isPromptNotUsable(failure)
    const agentRefused = agent !== undefined && isAgentNotAvailable(failure)
    return {
      reason: status === 400 && isQuestionViolation(message) ? INVALID_QUESTION_MESSAGE : message,
      note: promptNotUsable
        ? DRAFT_RESTORED_WITHOUT_PROMPT_NOTE
        : agentRefused
          ? DRAFT_RESTORED_WITHOUT_AGENT_NOTE
          : DRAFT_RESTORED_NOTE,
      agentRefused,
    }
  }
  const parkRefusal = (failure: unknown) => {
    const refusal = classifyRefusal(failure)
    if (!refusal) return
    const parked = { question, ...refusal }
    if (send.chatId) parkRefused(parkedRefusalsByChatId, send.chatId, parked)
    else if (sendingSpaceId) parkRefused(parkedRefusalsByNewChatSpaceId, sendingSpaceId, parked)
  }

  try {
    const { spaceId, scope, referencedLibraryIds, metadataFilter } = get()
    const useKnowledge = scope === 'all'
    // Only 'libraries' actually names a scope - 'none' sends an empty array, matching what the
    // chip bar shows.
    const libraryIds = scope === 'libraries' ? referencedLibraryIds : []
    if (!send.chatId) {
      if (!spaceId) {
        throw new Error('Kein Space für den neuen Chat ausgewählt')
      }
      const created = await createChat(spaceId, {
        useKnowledge,
        referencedLibraryIds: libraryIds,
        ...(metadataFilter ? { metadataFilter } : {}),
      })
      // A logout in between (e.g. a 401 elsewhere triggering authStore.logout()) must not
      // let this chat's id resurrect into the now-emptied store.
      if (isStaleSessionEpoch(sessionEpoch)) return
      // The question is sent to the created chat either way; only the view it was sent from
      // becomes that chat.
      const viewTakesChat = isSendingViewShown()
      send.chatId = created.id
      if (viewTakesChat) set({ chatId: created.id })
      // The settings this chat was just created with are the server's own record too - same
      // reasoning as loadChat above.
      confirmedSettingsByChatId.set(created.id, {
        scope,
        referencedLibraryIds: libraryIds,
        metadataFilter,
      })
      // Makes the implicitly created chat show up in its space's chat list immediately,
      // instead of only after a manual reload.
      useChatListStore.getState().upsertChat(spaceId, {
        id: created.id,
        spaceId: created.spaceId,
        authorId: created.authorId,
        title: created.title,
        useKnowledge: created.useKnowledge,
        referencedLibraryIds: created.referencedLibraryIds,
        status: created.status,
        createdAt: created.createdAt,
        updatedAt: created.updatedAt,
      })
    }
    const chatId = send.chatId

    // A settings PATCH may still be in flight for this chat; the backend answers using the
    // persisted settings, so await it first. Read per chat: the global pendingSettingsUpdate slot
    // may already be null while this chat's own chain is still running.
    const pendingChainForChat = settingsUpdateChains.get(chatId)
    if (pendingChainForChat) {
      await pendingChainForChat
    }

    const response = await streamQuery(
      question,
      chatId,
      useKnowledge,
      libraryIds,
      metadataFilter,
      usedPrompt?.id,
      {
        signal: answerAbort.signal,
        ...(agent ? { agentId: agent.id } : {}),
        ...(attachments.length > 0
          ? { attachmentIds: attachments.map((attachment) => attachment.id) }
          : {}),
        // Only the view the question was sent from shows its provisional answer.
        onProvisional: (text) => {
          if (!isStaleSessionEpoch(sessionEpoch) && isSendingViewShown()) {
            set({ streamingAnswer: text })
          }
        },
        onAgentRun: (run) => {
          if (!isStaleSessionEpoch(sessionEpoch) && isSendingViewShown()) {
            set({ streamingRun: run })
          }
        },
      },
    )
    // The query answer arriving after a logout must not resurrect messages/chatId into the
    // now-emptied store - the second of the two write-back paths after the await.
    if (isStaleSessionEpoch(sessionEpoch)) return
    inFlightSends.delete(send)
    recordCompletedTurn()
    persistedUserTurnsByChatId.set(
      chatId,
      Math.max(persistedUserTurnsByChatId.get(chatId) ?? 0, send.persistedUserTurnsBefore + 1),
    )
    if (spaceId) {
      // Moves the chat to the top of its space's list after every turn, mirroring the backend's
      // own updatedAt bump. Keyed by chat, so it applies whichever chat is shown now.
      useChatListStore.getState().touchChat(spaceId, response.chatId, new Date().toISOString())
      if (response.chatTitle) {
        useChatListStore.getState().updateChatTitle(spaceId, response.chatId, response.chatTitle)
      }
      if (isFirstTurn) {
        scheduleTitleReload(get, set, response.chatId, spaceId)
      }
      // The server brings a chat back from the person's archive with every own turn - also one
      // archived while this answer was still being generated.
      const listed = useChatListStore.getState().chatsBySpaceId[spaceId]
      const archivedMeanwhile =
        (isTargetChatShown() && get().archivedAt !== null) ||
        (listed !== undefined && !listed.some((chat) => chat.id === response.chatId))
      if (archivedWhenSent || archivedMeanwhile) {
        get().applyArchivedAt(chatId, null)
        notify('Chat aus dem Archiv zurückgeholt', 'info')
        void useChatListStore.getState().chatReturnedFromArchive(spaceId)
      }
    }
    if (isSendingViewShown()) set({ streamingAnswer: null, streamingRun: null })
    if (!isSendingViewShown() || send.persisted) {
      // Another chat shown now keeps its own state. The own chat, reloaded in the meantime, is
      // read again instead of appended to.
      set({ isLoading: isViewAwaitingAnswer(get().chatId) })
      if (isTargetChatShown()) reloadChatTurns(get, set, chatId)
      return
    }
    const assistantMessage: ChatMessage = {
      id: generateId(),
      role: 'assistant',
      content: response.answer,
      generatedByAi: response.generatedByAi,
      sources: response.sources,
      answeredWithoutKnowledge: response.metadata.answeredWithoutKnowledge ?? false,
      noKnowledgeAssignedToSpace: response.metadata.noKnowledgeAssignedToSpace ?? false,
      noKnowledgeAvailableInSpace: response.metadata.noKnowledgeAvailableInSpace ?? false,
      searchedLibraries: response.metadata.searchedLibraries ?? [],
      answerTruncated: response.metadata.answerTruncated ?? false,
      answerEmpty: response.metadata.answerEmpty ?? false,
      privateSourcesInContext: response.privateSourcesInContext,
      ...(response.evidence ? { evidence: response.evidence } : {}),
      ...(response.agentRun ? { agentRun: response.agentRun } : {}),
      ...(response.generatedFiles?.length ? { attachments: response.generatedFiles } : {}),
      timestamp: new Date(),
    }
    set((state) => ({
      messages: [...state.messages, assistantMessage],
      isLoading: isViewAwaitingAnswer(state.chatId),
      chatId: response.chatId,
      // Still the mechanical prefix fallback on a first turn until the delayed title reload.
      title: response.chatTitle ?? state.title,
      // The note state of this answer minus points removed since (removedNoteItemIdsByChatId).
      // Null only for an ephemeral query; the note then stays as it is.
      noteItems: response.noteItems
        ? visibleNoteItems(response.chatId, response.noteItems)
        : state.noteItems,
    }))
  } catch (err) {
    // A failure arriving after a logout must not write isLoading/error into the
    // now-emptied store either - same reasoning as the two success write-backs above.
    if (isStaleSessionEpoch(sessionEpoch)) return
    inFlightSends.delete(send)
    const isLoading = isViewAwaitingAnswer(get().chatId)
    if (isSendingViewShown()) set({ streamingAnswer: null, streamingRun: null })
    // Cancelled by the person: the server kept nothing, the question goes back to the input. A
    // turn that the server completed just before the cancellation shows up on the reload.
    if (answerAbort.signal.aborted) {
      set((state) => ({
        messages: state.messages.filter((m) => m !== send.userMessage),
        isLoading,
      }))
      if (send.chatId && isTargetChatShown()) reloadChatTurns(get, set, send.chatId)
      notify(ANSWER_CANCELLED_NOTE, 'info')
      return isTargetChatShown()
        ? { restoreDraft: question, onRestored: () => {}, keepAgent: agent !== undefined }
        : undefined
    }
    // A failure is shown in its own chat only, not in one the person switched to.
    if (!isTargetChatShown()) {
      set({ isLoading })
      parkRefusal(err)
      return
    }
    // TODO: Add retry UX (e.g. "Retry" button on failed messages)
    const message = errorMessage(err, 'Ein unerwarteter Fehler ist aufgetreten')
    // A question the server rejected (4xx) was not persisted: it leaves the history and goes
    // back to the input. The error only promises that once the input confirms it.
    const refusal = classifyRefusal(err)
    if (refusal) {
      const { reason, note, agentRefused } = refusal
      set((state) => ({
        messages: state.messages.filter((m) => m !== send.userMessage),
        error: reason,
        isLoading,
      }))
      return {
        restoreDraft: question,
        keepAgent: agent !== undefined && !agentRefused,
        onRestored: () => {
          if (isTargetChatShown() && get().error === reason) set({ error: `${reason} ${note}` })
        },
      }
    }
    set({ error: message, isLoading })
  } finally {
    inFlightSends.delete(send)
  }
}
