import type { DocumentStatus } from '@/shared/api/types'
import { currentSessionEpoch, isStaleSessionEpoch } from '@/shared/session/sessionEpoch'
import { countLibraryDocuments } from '../api/libraryApi'
import type { DocumentStatusCounts, GetDocumentState, SetDocumentState } from './documentStoreTypes'

const COUNTED_STATUSES: DocumentStatus[] = ['FAILED', 'PENDING', 'INDEXED']

// A moving connector run recounts at most this often per library (one request per state).
export const RUN_COUNT_INTERVAL_MS = 10_000

// The newest count request per library; an older one never overwrites a newer answer.
let countSequence = 0
const latestCountByLibrary: Record<string, number> = {}
// When the newest count per library started (Date.now()), the base of the run's throttle.
export const lastCountStartByLibrary: Record<string, number> = {}
// The follow-up count of a run step that fell within the interval; any newer count replaces it.
export const runCountTimeoutIds: Record<string, ReturnType<typeof setTimeout>> = {}

export function clearRunCount(libraryId: string) {
  clearTimeout(runCountTimeoutIds[libraryId])
  delete runCountTimeoutIds[libraryId]
}

export async function refreshStatusCounts(
  libraryId: string,
  set: SetDocumentState,
  get: GetDocumentState,
) {
  const sessionEpoch = currentSessionEpoch()
  const sequence = ++countSequence
  latestCountByLibrary[libraryId] = sequence
  lastCountStartByLibrary[libraryId] = Date.now()
  clearRunCount(libraryId)
  try {
    const numbers = await Promise.all(
      COUNTED_STATUSES.map((status) => countLibraryDocuments(libraryId, status)),
    )
    if (isStaleSessionEpoch(sessionEpoch) || latestCountByLibrary[libraryId] !== sequence) return
    const counts = Object.fromEntries(
      COUNTED_STATUSES.map((status, index) => [status, numbers[index]]),
    ) as DocumentStatusCounts
    set({ statusCountsByLibrary: { ...get().statusCountsByLibrary, [libraryId]: counts } })
  } catch {
    // Earlier counts stay on failure; a failed first count is recorded as such.
    if (isStaleSessionEpoch(sessionEpoch) || latestCountByLibrary[libraryId] !== sequence) return
    if (get().statusCountsByLibrary[libraryId] === undefined) {
      set({ statusCountsByLibrary: { ...get().statusCountsByLibrary, [libraryId]: null } })
    }
  }
}
