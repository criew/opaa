import { create } from 'zustand'
import type {
  SourceTypeKey,
  IndexingRunMode,
  IndexingRunResponse,
  IndexingStatus,
  IndexingStatusResponse,
} from '@/shared/api/types'
import { triggerIndexing, getIndexingStatus, getIndexingRuns } from '../api/indexingApi'
import { currentSessionEpoch, isStaleSessionEpoch } from '@/shared/session/sessionEpoch'
import { sourceRegistration } from '../components/sources/registry'
import { registerSessionStore } from '@/shared/session/resettableStores'
import { notify } from '@/shared/stores/notificationStore'
import { errorMessage } from '@/shared/utils/errorMessage'

const POLL_INTERVAL_MS = 2000

// Consecutive failed status fetches after which polling gives up ("Status unbekannt"). The delay
// doubles from POLL_INTERVAL_MS up to MAX_POLL_BACKOFF_MS in between.
export const MAX_CONSECUTIVE_STATUS_FAILURES = 5
const MAX_POLL_BACKOFF_MS = 30_000

// The exact German text the backend sends (409) for an UPLOAD library, which has no run type:
// triggerIndexing shows it and leaves the status untouched instead of FAILED.
export const UPLOAD_LIBRARY_INDEXING_ERROR =
  'Für UPLOAD-Bibliotheken gibt es keinen Indizierungslauf'

// Run state keyed per library, so every response and poll interval stays scoped to its library;
// one without a loaded status shows the IDLE default.
interface IndexingRunState {
  status: IndexingStatus
  documentCount: number
  totalDocuments: number
  documentsSkipped: number
  documentsFailed: number
  // Indexed documents including RSS attachments; can exceed documentCount for an RSS_FEED run.
  documentsIndexedTotal: number
  message: string | null
  timestamp: string | null
  isPolling: boolean
  // The library's sourceType decides the run wording, never a comparison of documentCount and
  // documentsIndexedTotal, which coincide for feed runs without attachments.
  sourceType: SourceTypeKey | null
  // Scopes (Confluence spaces, S3 bucket/prefix) the last listing-assessing full sync could not
  // list completely, independent of the latest run, so the warning survives later runs.
  unlistedScopeKeys: string[]
  // The category the newest run ended under, e.g. QUOTA_EXHAUSTED; always null below MANAGER.
  failureCategory: string | null
  // The newest run completed incomplete (request budget spent, a quota reached).
  incomplete: boolean
  // Polling gave up after MAX_CONSECUTIVE_STATUS_FAILURES; the last known status is kept.
  statusUnknown: boolean
}

export const IDLE_RUN_STATE: IndexingRunState = {
  status: 'IDLE',
  documentCount: 0,
  totalDocuments: 0,
  documentsSkipped: 0,
  documentsFailed: 0,
  documentsIndexedTotal: 0,
  message: null,
  timestamp: null,
  isPolling: false,
  sourceType: null,
  unlistedScopeKeys: [],
  failureCategory: null,
  incomplete: false,
  statusUnknown: false,
}

interface IndexingState {
  runsByLibrary: Record<string, IndexingRunState>
  // The last 10 runs per library with their protocols; runsByLibrary holds only the current run.
  runHistoryByLibrary: Record<string, IndexingRunResponse[]>

  triggerIndexing: (
    libraryId: string,
    sourceType: SourceTypeKey,
    runMode?: IndexingRunMode,
  ) => Promise<void>
  loadStatus: (libraryId: string, sourceType: SourceTypeKey) => Promise<void>
  loadRunHistory: (libraryId: string) => Promise<void>
  stopPolling: (libraryId: string) => void
  // Resumes polling after it gave up, starting with an immediate fetch.
  retryStatusPolling: (libraryId: string) => void
  reset: () => void
}

// One entry per library while it is polled. A tick schedules its successor only while its own
// entry is still the current one, so stopPolling also ends a tick that is still in flight.
interface PollHandle {
  timeoutId: ReturnType<typeof setTimeout> | null
  consecutiveFailures: number
}
const pollHandles: Record<string, PollHandle> = {}

/**
 * Formats a completed run's counts for the completion notice; isRssFeed (the library's
 * sourceType) picks the wording.
 */
function formatCompletionMessage(
  response: {
    documentCount: number
    totalDocuments: number
    documentsSkipped: number
    documentsFailed: number
    documentsIndexedTotal: number
  },
  isRssFeed: boolean,
): string {
  // Failures are named only when they occurred.
  const failedSuffix =
    response.documentsFailed > 0 ? `, davon ${response.documentsFailed} fehlgeschlagen` : ''
  if (isRssFeed) {
    return (
      `Indizierung abgeschlossen: ${response.totalDocuments} Feed-Einträge, ` +
      `${response.documentsSkipped} übersprungen, ${response.documentCount} indiziert ` +
      `(${response.documentsIndexedTotal} Dokumente insgesamt)${failedSuffix}`
    )
  }
  return `Indizierung abgeschlossen: ${response.documentCount} verarbeitet, ${response.documentsSkipped} übersprungen${failedSuffix}`
}

function setRun(
  libraryId: string,
  patch: Partial<IndexingRunState>,
  set: (partial: Partial<IndexingState>) => void,
  get: () => IndexingState,
) {
  const current = get().runsByLibrary[libraryId] ?? IDLE_RUN_STATE
  set({
    runsByLibrary: { ...get().runsByLibrary, [libraryId]: { ...current, ...patch } },
  })
}

export const useIndexingStore = create<IndexingState>((set, get) => ({
  runsByLibrary: {},
  runHistoryByLibrary: {},

  loadRunHistory: async (libraryId: string) => {
    const sessionEpoch = currentSessionEpoch()
    try {
      const response = await getIndexingRuns(libraryId)
      // A response arriving after a logout must not write into the now-emptied store.
      if (isStaleSessionEpoch(sessionEpoch)) return
      set({
        runHistoryByLibrary: { ...get().runHistoryByLibrary, [libraryId]: response.runs },
      })
    } catch {
      // The library detail page keeps showing the current status (runsByLibrary), even
      // when the log of earlier runs could not be loaded.
    }
  },

  triggerIndexing: async (
    libraryId: string,
    sourceType: SourceTypeKey,
    runMode?: IndexingRunMode,
  ) => {
    const sessionEpoch = currentSessionEpoch()
    try {
      // The backend reads source and configuration from the library (ADR-0018); sourceType is
      // only for this store's wording.
      const response = runMode
        ? await triggerIndexing(libraryId, runMode)
        : await triggerIndexing(libraryId)
      // After a logout: no write-back and no polling.
      if (isStaleSessionEpoch(sessionEpoch)) return
      setRun(
        libraryId,
        {
          status: response.status,
          documentCount: response.documentCount,
          totalDocuments: response.totalDocuments,
          documentsSkipped: response.documentsSkipped,
          documentsFailed: response.documentsFailed,
          documentsIndexedTotal: response.documentsIndexedTotal,
          message: response.message,
          timestamp: response.timestamp,
          sourceType,
          failureCategory: response.failureCategory ?? null,
          incomplete: Boolean(response.incomplete),
          statusUnknown: false,
        },
        set,
        get,
      )
      get().stopPolling(libraryId)
      startPolling(libraryId, set, get)
    } catch (err) {
      // A failure arriving after a logout must not write into the now-emptied store either.
      if (isStaleSessionEpoch(sessionEpoch)) return
      const message = errorMessage(err, 'Indizierung konnte nicht gestartet werden')
      // An UPLOAD library never had a run: only the notice reports it, status stays.
      const isUploadLibrary = message === UPLOAD_LIBRARY_INDEXING_ERROR
      if (!isUploadLibrary) {
        setRun(libraryId, { status: 'FAILED', message, sourceType }, set, get)
      }
      notify(message, 'error')
    }
  },

  loadStatus: async (libraryId: string, sourceType: SourceTypeKey) => {
    const sessionEpoch = currentSessionEpoch()
    // Reset to IDLE first, so a missing or failed fetch shows this library's own default.
    setRun(libraryId, { ...IDLE_RUN_STATE, sourceType }, set, get)
    try {
      const response = await getIndexingStatus(libraryId)
      // After a logout: no write-back and no polling.
      if (isStaleSessionEpoch(sessionEpoch)) return
      setRun(
        libraryId,
        {
          status: response.status,
          documentCount: response.documentCount,
          totalDocuments: response.totalDocuments,
          documentsSkipped: response.documentsSkipped,
          documentsFailed: response.documentsFailed,
          documentsIndexedTotal: response.documentsIndexedTotal,
          message: response.message,
          timestamp: response.timestamp,
          sourceType,
          unlistedScopeKeys: response.unlistedScopeKeys ?? [],
          failureCategory: response.failureCategory ?? null,
          incomplete: Boolean(response.incomplete),
        },
        set,
        get,
      )
      if (response.status === 'RUNNING') {
        startPolling(libraryId, set, get)
      }
    } catch {
      // Leaves the page on its IDLE default for this library rather than surfacing an error for a
      // status check the caller did not explicitly request.
    }
    // No run-history load here: LibraryIndexingHistorySection's own mount effect loads it.
  },

  stopPolling: (libraryId: string) => {
    const handle = pollHandles[libraryId]
    if (handle) {
      if (handle.timeoutId) clearTimeout(handle.timeoutId)
      delete pollHandles[libraryId]
    }
    setRun(libraryId, { isPolling: false }, set, get)
  },

  retryStatusPolling: (libraryId: string) => {
    get().stopPolling(libraryId)
    setRun(libraryId, { statusUnknown: false }, set, get)
    startPolling(libraryId, set, get, 0)
  },

  reset: () => {
    Object.keys(pollHandles).forEach((libraryId) => get().stopPolling(libraryId))
    set({
      runsByLibrary: {},
      // Per-user data: must not stay visible to the next user in the same tab.
      runHistoryByLibrary: {},
    })
  },
}))

registerSessionStore(useIndexingStore)

function startPolling(
  libraryId: string,
  set: (partial: Partial<IndexingState>) => void,
  get: () => IndexingState,
  firstDelayMs: number = POLL_INTERVAL_MS,
) {
  if (pollHandles[libraryId]) return
  const handle: PollHandle = { timeoutId: null, consecutiveFailures: 0 }
  pollHandles[libraryId] = handle
  setRun(libraryId, { isPolling: true }, set, get)
  scheduleTick(libraryId, handle, firstDelayMs, set, get)
}

function scheduleTick(
  libraryId: string,
  handle: PollHandle,
  delayMs: number,
  set: (partial: Partial<IndexingState>) => void,
  get: () => IndexingState,
) {
  handle.timeoutId = setTimeout(() => void runPollTick(libraryId, handle, set, get), delayMs)
}

function backoffDelayMs(consecutiveFailures: number): number {
  return Math.min(POLL_INTERVAL_MS * 2 ** consecutiveFailures, MAX_POLL_BACKOFF_MS)
}

async function runPollTick(
  libraryId: string,
  handle: PollHandle,
  set: (partial: Partial<IndexingState>) => void,
  get: () => IndexingState,
) {
  // Captured before the await: stopPolling only cancels the pending timeout, so a tick in flight
  // during reset() must not write its status back.
  const sessionEpoch = currentSessionEpoch()
  const isCurrent = () => !isStaleSessionEpoch(sessionEpoch) && pollHandles[libraryId] === handle
  let response: IndexingStatusResponse
  try {
    response = await getIndexingStatus(libraryId)
  } catch {
    if (!isCurrent()) return
    handle.consecutiveFailures += 1
    if (handle.consecutiveFailures >= MAX_CONSECUTIVE_STATUS_FAILURES) {
      get().stopPolling(libraryId)
      setRun(libraryId, { statusUnknown: true }, set, get)
      return
    }
    scheduleTick(libraryId, handle, backoffDelayMs(handle.consecutiveFailures), set, get)
    return
  }
  if (!isCurrent()) return
  handle.consecutiveFailures = 0
  // triggerIndexing/loadStatus set sourceType before polling starts.
  const isRssFeed = Boolean(
    sourceRegistration(get().runsByLibrary[libraryId]?.sourceType)?.runCountsEntries,
  )
  setRun(
    libraryId,
    {
      status: response.status,
      documentCount: response.documentCount,
      totalDocuments: response.totalDocuments,
      documentsSkipped: response.documentsSkipped,
      documentsFailed: response.documentsFailed,
      documentsIndexedTotal: response.documentsIndexedTotal,
      message: response.message,
      timestamp: response.timestamp,
      unlistedScopeKeys: response.unlistedScopeKeys ?? [],
      failureCategory: response.failureCategory ?? null,
      incomplete: Boolean(response.incomplete),
    },
    set,
    get,
  )

  if (response.status !== 'COMPLETED' && response.status !== 'FAILED') {
    scheduleTick(libraryId, handle, POLL_INTERVAL_MS, set, get)
    return
  }
  get().stopPolling(libraryId)
  void get().loadRunHistory(libraryId)
  if (response.status === 'COMPLETED') {
    notify(formatCompletionMessage(response, isRssFeed), 'success')
  } else {
    notify(response.message ?? 'Indizierung fehlgeschlagen', 'error')
  }
}
