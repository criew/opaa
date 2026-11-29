import type { DocumentStatus, LibraryDocumentResponse } from '@/shared/api/types'
import { apiErrorStatus } from '@/shared/api/apiErrorDetails'
import { currentSessionEpoch, isStaleSessionEpoch } from '@/shared/session/sessionEpoch'
import { errorMessage } from '@/shared/utils/errorMessage'
import { getLibraryDocuments } from '../api/libraryApi'
import { refreshStatusCounts } from './documentStatusCounts'
import {
  DEFAULT_PAGE_SIZE,
  type DocumentPageState,
  type GetDocumentState,
  type SetDocumentState,
} from './documentStoreTypes'

// Only a real 404 (unknown/foreign folderId, ADR-0020) counts; any other failure must surface as
// a normal error instead of bouncing the caller back to the library's root.
function isNotFoundError(err: unknown): boolean {
  return apiErrorStatus(err) === 404
}

const POLL_INTERVAL_MS = 3000
const POLLING_STOPPED_MESSAGE =
  'Die Dokumentliste wird nicht mehr automatisch aktualisiert, weil der Abruf fehlgeschlagen ist.'

const defaultPageState: DocumentPageState = {
  page: 0,
  size: DEFAULT_PAGE_SIZE,
  q: '',
  totalElements: 0,
  folderId: null,
  missingMetadataField: null,
  status: null,
}

export const pollIntervalIds: Record<string, ReturnType<typeof setInterval>> = {}

export type LoadOptions = {
  page?: number
  size?: number
  q?: string
  folderId?: string | null
  missingMetadataField?: string | null
  status?: DocumentStatus | null
}

type RequestedPageState = Omit<DocumentPageState, 'totalElements'>

// The newest unsettled list request per library; only it may write back. Its params also fill the
// next request's omitted options, so a page change during a search keeps the requested term.
let loadSequence = 0
export const latestRequestByLibrary: Record<
  string,
  { sequence: number; params: RequestedPageState }
> = {}

function isLatestRequest(libraryId: string, sequence: number): boolean {
  return latestRequestByLibrary[libraryId]?.sequence === sequence
}

function settleRequest(libraryId: string, sequence: number) {
  if (isLatestRequest(libraryId, sequence)) delete latestRequestByLibrary[libraryId]
}

function hasPendingDocument(documents: LibraryDocumentResponse[] | undefined): boolean {
  return (documents ?? []).some((doc) => doc.status === 'PENDING')
}

/** Whether a document that was PENDING before is now settled (or gone) - the counts moved. */
function pendingSettled(
  before: LibraryDocumentResponse[] | undefined,
  after: LibraryDocumentResponse[],
): boolean {
  const stillPending = new Set(after.filter((doc) => doc.status === 'PENDING').map((doc) => doc.id))
  return (before ?? []).some((doc) => doc.status === 'PENDING' && !stillPending.has(doc.id))
}

// The implementation of loadDocuments, outside the store so the folder-not-found fallback can
// recurse with isFolderFallbackRetry=true without clearing folderNotFoundMessage. A background
// load (poll tick) leaves isLoading and error alone; on failure it stops polling and sets
// pollingStoppedMessage.
export async function runLoadDocuments(
  libraryId: string,
  options: LoadOptions | undefined,
  set: SetDocumentState,
  get: GetDocumentState,
  mode: { isFolderFallbackRetry: boolean; background?: boolean },
) {
  // Captured before the await: a response after a logout (resetAllStores) neither writes back nor
  // starts polling.
  const sessionEpoch = currentSessionEpoch()
  const previous: RequestedPageState =
    latestRequestByLibrary[libraryId]?.params ??
    get().pageStateByLibrary[libraryId] ??
    defaultPageState
  const page = options?.page ?? previous.page
  const size = options?.size ?? previous.size
  const q = options?.q ?? previous.q
  // An explicit `folderId` key wins, even null (the root); only its absence keeps `previous`.
  const folderId =
    options && Object.prototype.hasOwnProperty.call(options, 'folderId')
      ? (options.folderId ?? null)
      : previous.folderId
  // Same rule as folderId: an explicit null clears the filter.
  const missingMetadataField =
    options && Object.prototype.hasOwnProperty.call(options, 'missingMetadataField')
      ? (options.missingMetadataField ?? null)
      : previous.missingMetadataField
  const status =
    options && Object.prototype.hasOwnProperty.call(options, 'status')
      ? (options.status ?? null)
      : previous.status

  const sequence = ++loadSequence
  latestRequestByLibrary[libraryId] = {
    sequence,
    params: { page, size, q, folderId, missingMetadataField, status },
  }
  if (!mode.background) set({ isLoading: true, error: null })
  try {
    const response = await getLibraryDocuments(libraryId, {
      page,
      size,
      q,
      folderId,
      missingMetadataField,
      status,
    })
    if (isStaleSessionEpoch(sessionEpoch) || !isLatestRequest(libraryId, sequence)) return
    settleRequest(libraryId, sequence)
    const settled = pendingSettled(get().documentsByLibrary[libraryId], response.items)
    set({
      documentsByLibrary: { ...get().documentsByLibrary, [libraryId]: response.items },
      pageStateByLibrary: {
        ...get().pageStateByLibrary,
        [libraryId]: {
          page: response.page,
          size: response.size,
          q,
          totalElements: response.totalElements,
          folderId,
          missingMetadataField,
          status,
        },
      },
      foldersByLibrary: { ...get().foldersByLibrary, [libraryId]: response.folders },
      breadcrumbByLibrary: { ...get().breadcrumbByLibrary, [libraryId]: response.breadcrumb },
      ...(mode.background ? {} : { isLoading: false, pollingStoppedMessage: null }),
      // A new successful load clears the hint, except the fallback retry that produces it.
      ...(mode.isFolderFallbackRetry || mode.background ? {} : { folderNotFoundMessage: null }),
    })
    if (settled) void refreshStatusCounts(libraryId, set, get)
    if (hasPendingDocument(response.items)) {
      startPolling(libraryId, set, get)
    } else {
      get().stopPolling(libraryId)
    }
  } catch (err) {
    if (isStaleSessionEpoch(sessionEpoch) || !isLatestRequest(libraryId, sequence)) return
    settleRequest(libraryId, sequence)
    if (mode.background) {
      get().stopPolling(libraryId)
      set({ pollingStoppedMessage: POLLING_STOPPED_MESSAGE })
      return
    }
    // An unknown/foreign folderId answers 404 (ADR-0020): fall back to the root exactly once
    // (folderId is null on the retry) and let the caller show a recoverable hint. Any other
    // failure surfaces as a normal error.
    if (folderId !== null && isNotFoundError(err)) {
      set({ folderNotFoundMessage: 'Der Ordner wurde nicht gefunden. Zurück zur Wurzelebene.' })
      await runLoadDocuments(libraryId, { ...options, folderId: null, page: 0 }, set, get, {
        isFolderFallbackRetry: true,
      })
      return
    }
    const message = errorMessage(err, 'Dokumente konnten nicht geladen werden')
    set({ error: message, isLoading: false })
  }
}

// Re-fetches the view a library's list shows, so a mutation is followed by server truth. Omitted
// options resolve to the newest requested view, so a reload never reverts a change in flight. A
// mutation may move the status counts too.
export async function reloadCurrentPage(libraryId: string, get: GetDocumentState) {
  await Promise.all([get().loadDocuments(libraryId, {}), get().loadStatusCounts(libraryId)])
}

function startPolling(libraryId: string, set: SetDocumentState, get: GetDocumentState) {
  if (pollIntervalIds[libraryId]) return

  // A tick re-requests the newest view. It skips while another request for the library runs: that
  // one refreshes the list, and a later tick would discard its response.
  pollIntervalIds[libraryId] = setInterval(() => {
    if (latestRequestByLibrary[libraryId]) return
    void runLoadDocuments(libraryId, {}, set, get, {
      isFolderFallbackRetry: false,
      background: true,
    })
  }, POLL_INTERVAL_MS)
}
