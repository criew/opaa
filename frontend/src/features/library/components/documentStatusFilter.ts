import type { DocumentStatus } from '@/shared/api/types'
import type { DocumentStatusCounts } from '../stores/documentStore'
import { DOCUMENT_STATUS_WORDS } from './indexingLabels'
import { formatNumber } from '@/shared/utils/formatDate'

const FILTER_STATUSES: readonly DocumentStatus[] = ['FAILED', 'PENDING']

/** Below this many document rows in the library no list filter appears (guidelines 5.3). */
const MIN_ROWS = 5

/**
 * The status filter's options with their row counts. A state is offered from five library rows on
 * and only while it shortens the list (guidelines 5.3); the active one always stays offered.
 */
export function statusFilterOptions(
  counts: DocumentStatusCounts | null | undefined,
  active: DocumentStatus | null,
): Array<[DocumentStatus, string]> {
  const total = counts ? counts.FAILED + counts.PENDING + counts.INDEXED : 0
  return FILTER_STATUSES.filter(
    (status) =>
      status === active ||
      (counts != null && total >= MIN_ROWS && counts[status] > 0 && counts[status] < total),
  ).map((status) => [
    status,
    counts
      ? `${DOCUMENT_STATUS_WORDS[status]} (${formatNumber(counts[status])})`
      : DOCUMENT_STATUS_WORDS[status],
  ])
}
