import { useSearchParams } from 'react-router'
import type { DocumentStatus } from '@/shared/api/types'
import { useFeatureEnabled } from '@/shared/session/useFeatureEnabled'
import { DEFAULT_PAGE_SIZE, useDocumentStore } from '../stores/documentStore'

/** The states the toolbar filters by; a finished document is what the unfiltered list shows. */
const FILTERED_STATUSES: readonly DocumentStatus[] = ['FAILED', 'PENDING']

/**
 * The URL state of the Reiter „Dokumente": open folder, Pflege-Anker filter and status filter
 * (?status=FAILED from the head). Both filters are bibliotheksweit and exclusive. Every navigation
 * first calls onLeaveList, dropping search and selection; the load effect follows the URL.
 */
export function useDocumentsUrlState(libraryId: string, onLeaveList: () => void) {
  const loadDocuments = useDocumentStore((s) => s.loadDocuments)

  // The open folder is URL state (?folder=<id>), so reloads and bookmarks land in it.
  const [searchParams, setSearchParams] = useSearchParams()
  const folderIdParam = searchParams.get('folder')
  // The Pflege-Anker filter is URL state (?missingField=<core field key>); without metadata
  // (ADR-0044) such a link lists the plain documents.
  const metadataEnabled = useFeatureEnabled('metadata')
  const missingFieldParam = metadataEnabled ? searchParams.get('missingField') : null
  const rawStatus = searchParams.get('status')
  const statusParam: DocumentStatus | null =
    FILTERED_STATUSES.find((status) => status === rawStatus) ?? null

  // Opens (or leaves) the status filter's list - bibliotheksweit like the anchor's.
  function setStatusFilter(status: DocumentStatus | null) {
    onLeaveList()
    const next = new URLSearchParams(searchParams)
    next.delete('folder')
    next.delete('missingField')
    if (status) {
      next.set('status', status)
    } else {
      next.delete('status')
    }
    setSearchParams(next)
  }

  // Opens or leaves the anchor's bibliotheksweit worklist; folder, search and selection reset.
  function setMissingFieldFilter(fieldKey: string | null) {
    onLeaveList()
    const next = new URLSearchParams(searchParams)
    next.delete('folder')
    next.delete('status')
    if (fieldKey) {
      next.set('missingField', fieldKey)
    } else {
      next.delete('missingField')
    }
    setSearchParams(next)
  }

  // Navigates via the URL's folder param (null = root), which the load effect follows; clears a
  // running search.
  function navigateToFolder(folderId: string | null) {
    onLeaveList()
    // A search hit may link the folder already loaded: the URL does not change, so reload
    // explicitly to leave the search results.
    if (folderId === folderIdParam && !missingFieldParam && !statusParam) {
      void loadDocuments(libraryId, { page: 0, size: DEFAULT_PAGE_SIZE, q: '', folderId })
      return
    }
    const next = new URLSearchParams(searchParams)
    if (folderId) {
      next.set('folder', folderId)
    } else {
      next.delete('folder')
    }
    // Browsing a folder leaves the bibliotheksweite lists of both filters.
    next.delete('missingField')
    next.delete('status')
    setSearchParams(next)
  }

  return {
    searchParams,
    setSearchParams,
    folderIdParam,
    metadataEnabled,
    missingFieldParam,
    setMissingFieldFilter,
    statusParam,
    // A ?status= that names no filtered state, e.g. from a mistyped link.
    invalidStatusParam: rawStatus !== null && statusParam === null,
    setStatusFilter,
    navigateToFolder,
  }
}
