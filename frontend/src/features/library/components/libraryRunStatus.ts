import type { IndexingRunResponse } from '@/shared/api/types'

/**
 * The newest run as the polled status tells a caller without history access: outcome, failed
 * documents and incompleteness, so the head says the same word. Below MANAGER the failure category
 * is withheld, so the word stays „Fehlgeschlagen“ or „Teilweise fehlgeschlagen“.
 */
export function runFromStatus(
  status: {
    status: string
    documentCount: number
    totalDocuments: number
    documentsSkipped: number
    documentsFailed: number
    documentsIndexedTotal: number
    failureCategory: string | null
    incomplete: boolean
    timestamp: string | null
  },
  lastIndexedAt: string | undefined,
): IndexingRunResponse | null {
  if (status.status !== 'COMPLETED' && status.status !== 'FAILED') return null
  const at = (status.status === 'COMPLETED' ? lastIndexedAt : undefined) ?? status.timestamp ?? ''
  return {
    id: 'status',
    status: status.status,
    triggeredBy: 'MANUAL',
    runMode: 'FULL',
    documentCount: status.documentCount,
    totalDocuments: status.totalDocuments,
    documentsSkipped: status.documentsSkipped,
    documentsFailed: status.documentsFailed,
    documentsIndexedTotal: status.documentsIndexedTotal,
    failureCategory: status.failureCategory,
    incomplete: status.incomplete,
    startedAt: at,
    events: [],
    eventsTruncatedCount: 0,
  }
}

/** Before the status arrives, the list entry tells how the newest run ended. */
export function lastRunOf(
  entry: { lastRunStatus?: string; lastIndexedAt?: string } | undefined,
): { status: 'COMPLETED' | 'FAILED'; at: string | null } | null {
  if (entry?.lastRunStatus === 'COMPLETED') {
    return { status: 'COMPLETED', at: entry.lastIndexedAt ?? null }
  }
  if (entry?.lastRunStatus === 'FAILED') return { status: 'FAILED', at: null }
  return null
}
