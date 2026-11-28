import axios from 'axios'
import type {
  ChatCreateRequest,
  ChatBulkAction,
  ChatBulkActionResult,
  ChatDetail,
  ChatSummary,
  ChatSummaryPage,
  ChatSearchRequest,
  ChatSearchResponse,
  ChatUpdateRequest,
} from '@/shared/api/types'
import { isErrorResponse } from '@/shared/api/types'
import { apiClient as client, apiRequest } from '@/shared/api/api'

export async function listSpaceChats(spaceId: string): Promise<ChatSummary[]> {
  return apiRequest(() => client.get<ChatSummary[]>(`/v1/spaces/${spaceId}/chats`))
}

export async function createChat(
  spaceId: string,
  request?: ChatCreateRequest,
): Promise<ChatDetail> {
  return apiRequest(() => client.post<ChatDetail>(`/v1/spaces/${spaceId}/chats`, request))
}

export async function getChat(chatId: string): Promise<ChatDetail> {
  return apiRequest(() => client.get<ChatDetail>(`/v1/chats/${chatId}`))
}

export async function updateChat(chatId: string, request: ChatUpdateRequest): Promise<ChatDetail> {
  return apiRequest(() => client.patch<ChatDetail>(`/v1/chats/${chatId}`, request))
}

export async function deleteChat(chatId: string): Promise<void> {
  await apiRequest(() => client.delete(`/v1/chats/${chatId}`))
}

/** Pins the chat for the current person only; the chat itself (and its updatedAt) is unchanged. */
export async function pinChat(chatId: string): Promise<ChatSummary> {
  return apiRequest(() => client.put<ChatSummary>(`/v1/chats/${chatId}/pin`))
}

export async function unpinChat(chatId: string): Promise<void> {
  await apiRequest(() => client.delete(`/v1/chats/${chatId}/pin`))
}

/**
 * Moves the chat into the current person's chat archive - a personal filing that unpins it and
 * leaves the chat itself unchanged. Not to be confused with an archived space.
 */
export async function archiveChat(chatId: string): Promise<ChatSummary> {
  return apiRequest(() => client.put<ChatSummary>(`/v1/chats/${chatId}/archive`))
}

/** Brings the chat back from the current person's chat archive, unpinned. */
export async function unarchiveChat(chatId: string): Promise<ChatSummary> {
  return apiRequest(() => client.delete<ChatSummary>(`/v1/chats/${chatId}/archive`))
}

/** One page of the current person's chat archive in a space, most recently archived first. */
export async function listArchivedSpaceChats(
  spaceId: string,
  page: number,
  size: number,
): Promise<ChatSummaryPage> {
  return apiRequest(() =>
    client.get<ChatSummaryPage>(`/v1/spaces/${spaceId}/chats/archived`, {
      params: { page, size },
    }),
  )
}

/** The chat search refused a request for its rate limit; the wait comes from `Retry-After`. */
export class ChatSearchRateLimitedError extends Error {
  readonly retryAfterSeconds: number | null

  constructor(retryAfterSeconds: number | null) {
    super('TOO_MANY_REQUESTS')
    this.name = 'ChatSearchRateLimitedError'
    this.retryAfterSeconds = retryAfterSeconds
  }
}

const CHAT_SEARCH_FAILED = 'Die Chatsuche ist fehlgeschlagen. Bitte später erneut versuchen.'

/**
 * Full-text search over the person's own chats of a space, archive included. The term travels in
 * the body only, never in the URL. A refusal arrives as the backend's German message, a rate
 * limit as {@link ChatSearchRateLimitedError}, anything else as one generic German message.
 */
export async function searchSpaceChats(
  spaceId: string,
  request: ChatSearchRequest,
  signal?: AbortSignal,
): Promise<ChatSearchResponse> {
  try {
    const { data } = await client.post<ChatSearchResponse>(
      `/v1/spaces/${spaceId}/chats/search`,
      request,
      { signal },
    )
    return data
  } catch (err) {
    if (axios.isCancel(err)) throw err
    if (axios.isAxiosError(err) && err.response?.status === 429) {
      const header = err.response.headers['retry-after']
      const seconds = typeof header === 'string' ? Number.parseInt(header, 10) : Number.NaN
      throw new ChatSearchRateLimitedError(Number.isFinite(seconds) ? seconds : null)
    }
    const data = axios.isAxiosError(err) ? err.response?.data : undefined
    throw new Error(isErrorResponse(data) ? data.error : CHAT_SEARCH_FAILED, { cause: err })
  }
}

/**
 * Applies one action to several of the person's own chats of a space. Ids the server does not
 * count as the person's own are skipped silently; the result names the chats actually affected.
 */
export async function applyChatBulkAction(
  spaceId: string,
  action: ChatBulkAction,
  chatIds: string[],
): Promise<ChatBulkActionResult> {
  return apiRequest(() =>
    client.post<ChatBulkActionResult>(`/v1/spaces/${spaceId}/chats/bulk-actions`, {
      action,
      chatIds,
    }),
  )
}

/**
 * Removes one point of a chat's Gesprächsnotiz. Immediate and without a confirmation step;
 * the point is not blocked for the future - the condensation may create it again if the person
 * states the same thing again (ADR-0031).
 */
export async function deleteChatNoteItem(chatId: string, itemId: string): Promise<void> {
  await apiRequest(() => client.delete(`/v1/chats/${chatId}/note-items/${itemId}`))
}

const CHAT_PDF_EXPORT_FAILED = 'Der Chat konnte nicht als PDF exportiert werden.'

/** The German message of an ErrorResponse inside a blob body, `null` for anything else. */
async function blobErrorMessage(body: unknown): Promise<string | null> {
  if (!(body instanceof Blob)) return null
  try {
    const parsed: unknown = JSON.parse(await body.text())
    return isErrorResponse(parsed) ? parsed.error : null
  } catch {
    return null
  }
}

/**
 * The error a failed PDF export reports. With `responseType: 'blob'` a refusal arrives as a blob
 * too; its German message is read from it, anything unreadable becomes one generic message.
 * Separate from {@link exportChatPdf} because a blob response body hangs against msw/node in the
 * jsdom tests, so the mapping is tested with a constructed error instead.
 */
export async function chatPdfExportError(err: unknown): Promise<Error> {
  const message = axios.isAxiosError(err) ? await blobErrorMessage(err.response?.data) : null
  return new Error(message ?? CHAT_PDF_EXPORT_FAILED, { cause: err })
}

/** The chat as a PDF, built by the server; a refusal as {@link chatPdfExportError}. */
export async function exportChatPdf(chatId: string): Promise<Blob> {
  try {
    const { data } = await client.get<Blob>(`/v1/chats/${chatId}/export/pdf`, {
      responseType: 'blob',
    })
    return data
  } catch (err) {
    throw await chatPdfExportError(err)
  }
}
