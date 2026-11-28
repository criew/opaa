import type {
  DocumentStatus,
  IndexingRunEventCategory,
  IndexingRunMode,
  IndexingTriggerSource,
} from '@/shared/api/types'

const documentStatusLabels: Record<DocumentStatus, string> = {
  PENDING: 'wird verarbeitet',
  INDEXED: 'indiziert',
  FAILED: 'fehlgeschlagen',
}

export function documentStatusLabel(status: DocumentStatus | string | undefined): string {
  if (!status) return ''
  return documentStatusLabels[status as DocumentStatus] ?? status
}

// German categories of a run's protocol entries, one-to-one with the backend's
// IndexingEventCategory.
const indexingRunEventCategoryLabels: Record<IndexingRunEventCategory, string> = {
  REJECTED: 'Abgewiesen',
  UNREACHABLE: 'Nicht abrufbar',
  UNSUPPORTED_FORMAT: 'Format nicht unterstützt',
  ALLOWLIST: 'Allowlist',
  ERROR: 'Fehler',
  // Indexed anyway; only the mismatch of extension and detected content is reported.
  FORMAT_MISMATCH: 'Endung weicht vom Inhalt ab',
  // Indexed anyway, without a malware scan: the scanner could not judge it (policy ACCEPT).
  UNSCANNED: 'Ohne Virenprüfung aufgenommen',
  SCHEDULE_SKIPPED: 'Geplanter Lauf übersprungen',
  // Gone at the source and removed at the end of a successful, complete run: a note, not an error.
  REMOVED: 'In der Quelle entfernt',
  // The source throttled the run and it slowed down instead of failing - one summary note.
  RATE_LIMITED: 'Ratenbegrenzung',
  // The request budget of the source or the page budget of text recognition; the run is incomplete.
  BUDGET_EXHAUSTED: 'Budget erschöpft',
  // Text recognition of scanned PDFs (ADR-0069): read, failed on the service (no lock), locked for
  // this document, or deferred to the next run by the page budget.
  TEXT_RECOGNIZED: 'Per Texterkennung gelesen',
  TEXT_RECOGNITION_FAILED: 'Texterkennung gescheitert',
  TEXT_RECOGNITION_BLOCKED: 'Texterkennung gesperrt',
  TEXT_RECOGNITION_PENDING: 'Texterkennung ausstehend',
  // The run's own figures, one note per run for a source that counts them.
  SUMMARY: 'Kennzahlen',
  // Counts per class of what the cleanup after extraction found; the document was indexed.
  SUSPICIOUS_PATTERNS: 'Auffällige Muster',
}

// ADR-0023, Entscheidung 4: the Betriebsart of a run, a complete listing (which may remove what it
// no longer meets) or only changes.
const indexingRunModeLabels: Record<IndexingRunMode, string> = {
  FULL: 'Vollabgleich',
  INCREMENTAL: 'Inkrementell',
  // ADR-0027, Entscheidung 3: started by an S3 event notification, checks reported keys only.
  EVENT: 'Ereignislauf',
}

export function indexingRunModeLabel(mode: IndexingRunMode | string | undefined): string {
  if (!mode) return ''
  return indexingRunModeLabels[mode as IndexingRunMode] ?? mode
}

const indexingTriggerSourceLabels: Record<IndexingTriggerSource, string> = {
  MANUAL: 'manuell gestartet',
  SCHEDULED: 'per Zeitplan',
  WEBHOOK: 'per Webhook',
}

/** Who started a run - shown in the run history beside the run mode. */
export function indexingTriggerSourceLabel(
  source: IndexingTriggerSource | string | undefined,
): string {
  if (!source) return ''
  return indexingTriggerSourceLabels[source as IndexingTriggerSource] ?? source
}

export function indexingRunEventCategoryLabel(
  category: IndexingRunEventCategory | string | undefined,
): string {
  if (!category) return ''
  return indexingRunEventCategoryLabels[category as IndexingRunEventCategory] ?? category
}

/** The state words of a document, capitalised like the states of runs and of the library. */
export const DOCUMENT_STATUS_WORDS: Record<DocumentStatus, string> = {
  INDEXED: 'Indiziert',
  PENDING: 'Wird verarbeitet',
  FAILED: 'Fehlgeschlagen',
}
