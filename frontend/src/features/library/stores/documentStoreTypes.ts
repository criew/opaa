import type {
  BulkDocumentDeleteResponse,
  DocumentStatus,
  LibraryDocumentResponse,
  LibraryFolderBreadcrumbItem,
  LibraryFolderListItem,
} from '@/shared/api/types'

export const DEFAULT_PAGE_SIZE = 20

// The paging/search state a library's list was last loaded with, so poll ticks and refreshes after
// a change re-fetch the view the user is looking at.
export interface DocumentPageState {
  page: number
  size: number
  q: string
  totalElements: number
  // The folder being browsed (ADR-0020); null means the library's root, as in the backend.
  folderId: string | null
  // Pflege-Anker filter: a core field key whose empty documents are listed, or null. Like q, it
  // makes the list bibliotheksweit.
  missingMetadataField: string | null
  // Status filter; also a bibliotheksweit list of document rows.
  status: DocumentStatus | null
}

/** How many document rows of a library are in each state, attachments counted on their own. */
export type DocumentStatusCounts = Record<DocumentStatus, number>

export interface DocumentState {
  documentsByLibrary: Record<string, LibraryDocumentResponse[]>
  pageStateByLibrary: Record<string, DocumentPageState>
  // Subfolders and breadcrumb of the requested folder; both empty at the root and during a search,
  // which is always bibliotheksweit (ADR-0020, Entscheidung 4).
  foldersByLibrary: Record<string, LibraryFolderListItem[]>
  breadcrumbByLibrary: Record<string, LibraryFolderBreadcrumbItem[]>
  // Refreshed after every change to the documents, when a polled document leaves PENDING and while
  // a connector run moves; not on paging or searching. Absent during the first count, null when it
  // failed.
  statusCountsByLibrary: Record<string, DocumentStatusCounts | null>
  isLoading: boolean
  error: string | null
  // Set instead of `error` when the requested folder is unknown/foreign (404): loadDocuments falls
  // back to the root and shows this hint, so a stale deep link recovers into a valid view.
  folderNotFoundMessage: string | null
  // Set when a poll tick failed and automatic refresh stopped; cleared by the next foreground load.
  pollingStoppedMessage: string | null
  folderError: string | null
  // One message per failed file of a batch, so outcomes do not overwrite each other. The caller
  // clears it when starting a new batch, not uploadNewDocument.
  uploadErrors: string[]
  deleteError: string | null
  isUploading: boolean
  // Seconds the running upload waits out a 429 before resending; null while not waiting.
  uploadWaitSeconds: number | null

  reset: () => void
  loadDocuments: (
    libraryId: string,
    options?: {
      page?: number
      size?: number
      q?: string
      folderId?: string | null
      missingMetadataField?: string | null
      status?: DocumentStatus | null
    },
  ) => Promise<void>
  /** Counts the library's document rows per state; a failure leaves the last counts. */
  loadStatusCounts: (libraryId: string) => Promise<void>
  /**
   * Counts anew for a step of a running connector run. Within RUN_COUNT_INTERVAL_MS of the
   * library's last count it counts once at the end of that interval instead.
   */
  refreshStatusCountsDuringRun: (libraryId: string) => Promise<void>
  /** Drops the follow-up count refreshStatusCountsDuringRun scheduled for the library. */
  stopRunCounting: (libraryId: string) => void
  /**
   * Uploads one file into the open folder. A 429 is waited out (Retry-After) and the same file
   * sent again; an abort of `signal` ends such a wait, and the file counts as refused.
   */
  uploadNewDocument: (
    libraryId: string,
    file: File,
    folderPath?: string,
    signal?: AbortSignal,
  ) => Promise<void>
  removeDocument: (libraryId: string, documentId: string) => Promise<void>
  /** Deletes the chosen documents; the per-id outcome, or undefined after a session change. */
  removeDocuments: (
    libraryId: string,
    documentIds: string[],
  ) => Promise<BulkDocumentDeleteResponse | undefined>
  createFolder: (libraryId: string, name: string, parentFolderId?: string | null) => Promise<void>
  renameFolder: (libraryId: string, folderId: string, name: string) => Promise<void>
  removeFolder: (libraryId: string, folderId: string) => Promise<void>
  // Appends a batch-level message that names no single file (e.g. files skipped client-side).
  reportUploadError: (message: string) => void
  clearUploadErrors: () => void
  clearDeleteError: () => void
  clearFolderError: () => void
  clearFolderNotFoundMessage: () => void
  stopPolling: (libraryId: string) => void
}

/** Writes and reads of the document store, as its helpers outside `create` take them. */
export type SetDocumentState = (partial: Partial<DocumentState>) => void
export type GetDocumentState = () => DocumentState
