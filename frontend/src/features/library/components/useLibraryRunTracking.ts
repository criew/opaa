import type { Dispatch, SetStateAction } from 'react'
import { useEffect, useRef, useState } from 'react'
import type { IndexingRunResponse, SourceTypeKey } from '@/shared/api/types'
import { useDocumentStore } from '../stores/documentStore'
import { IDLE_RUN_STATE, useIndexingStore } from '../stores/indexingStore'
import { useLibraryStore } from '../stores/libraryStore'

// A stable empty history: a selector must not return a fresh array for an unchanged slice.
const NO_RUNS: IndexingRunResponse[] = []

interface UseLibraryRunTrackingOptions {
  libraryId: string | undefined
  /** The connector's type; `null` for an upload library or while the details are missing. */
  connectorSourceType: SourceTypeKey | null
  /** The run history answers from MANAGER on only; below, the head reads the polled status. */
  mayReadRuns: boolean
  /** Bumped when a run finishes, so the private storage figure is read anew. */
  setStorageRefreshToken: Dispatch<SetStateAction<number>>
}

/**
 * The runs of the library detail page. Polling lives at page level, so a running run stays visible
 * in the head on every tab (guidelines 5.7). A finished run reloads the library head and bumps the
 * documents area's refresh token; each step of a running run recounts the filter counts.
 */
export function useLibraryRunTracking({
  libraryId,
  connectorSourceType,
  mayReadRuns,
  setStorageRefreshToken,
}: UseLibraryRunTrackingOptions) {
  const loadLibraries = useLibraryStore((s) => s.loadLibraries)
  const loadLibraryDetails = useLibraryStore((s) => s.loadLibraryDetails)
  const run = useIndexingStore((s) =>
    libraryId ? (s.runsByLibrary[libraryId] ?? IDLE_RUN_STATE) : IDLE_RUN_STATE,
  )
  const loadStatus = useIndexingStore((s) => s.loadStatus)
  const stopPolling = useIndexingStore((s) => s.stopPolling)
  const loadRunHistory = useIndexingStore((s) => s.loadRunHistory)
  const runs = useIndexingStore((s) =>
    libraryId ? (s.runHistoryByLibrary[libraryId] ?? NO_RUNS) : NO_RUNS,
  )

  useEffect(() => {
    if (!libraryId || !connectorSourceType) return
    void loadStatus(libraryId, connectorSourceType)
    // The head's state reads the newest run, so the history loads with the page.
    if (mayReadRuns) void loadRunHistory(libraryId)
    return () => stopPolling(libraryId)
  }, [libraryId, connectorSourceType, mayReadRuns, loadStatus, loadRunHistory, stopPolling])

  const isRunning = run.status === 'RUNNING'
  const runProgressPercent =
    run.totalDocuments > 0
      ? Math.round(((run.documentCount + run.documentsSkipped) / run.totalDocuments) * 100)
      : 0

  const [documentsRefreshToken, setDocumentsRefreshToken] = useState(0)
  const wasRunningRef = useRef(false)
  useEffect(() => {
    if (wasRunningRef.current && !isRunning && libraryId) {
      void loadLibraryDetails(libraryId)
      if (mayReadRuns) void loadRunHistory(libraryId)
      else void loadLibraries()
      setDocumentsRefreshToken((token) => token + 1)
      setStorageRefreshToken((token) => token + 1)
    }
    wasRunningRef.current = isRunning
  }, [
    isRunning,
    libraryId,
    mayReadRuns,
    loadLibraryDetails,
    loadLibraries,
    loadRunHistory,
    setStorageRefreshToken,
  ])

  // The running run's progress from the polled status - the head and the run row show this count.
  const running =
    connectorSourceType && isRunning && !run.statusUnknown
      ? {
          percent: runProgressPercent,
          done: run.documentCount + run.documentsSkipped,
          total: run.totalDocuments,
        }
      : null

  // Each step of a running run moves rows between states; the filter counts follow, throttled in
  // the store. The run's end recounts via refreshToken.
  const refreshStatusCountsDuringRun = useDocumentStore((s) => s.refreshStatusCountsDuringRun)
  const stopRunCounting = useDocumentStore((s) => s.stopRunCounting)
  const runSteps = running ? running.done + run.documentsFailed : undefined
  const lastRunStepsRef = useRef<number | undefined>(undefined)
  useEffect(() => {
    const previous = lastRunStepsRef.current
    lastRunStepsRef.current = runSteps
    if (!libraryId || runSteps === undefined || previous === undefined) return
    if (previous === runSteps) return
    void refreshStatusCountsDuringRun(libraryId)
    return () => stopRunCounting(libraryId)
  }, [libraryId, runSteps, refreshStatusCountsDuringRun, stopRunCounting])

  return { run, runs, isRunning, running, documentsRefreshToken }
}
