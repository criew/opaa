import { useEffect, useRef, useState, type DragEvent } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import MenuItem from '@mui/material/MenuItem'
import Select from '@mui/material/Select'
import RowMenu from '@/shared/ui/RowMenu'
import type { DocumentStatus, SourceTypeKey, LibraryDocumentResponse } from '@/shared/api/types'
import { TextAction } from '@/shared/ui/DetailSection'
import type { ConfluenceSpaceRef } from '../utils/confluenceSource'
import { confirmAction } from '@/shared/stores/confirmStore'
import { DEFAULT_PAGE_SIZE, useDocumentStore } from '../stores/documentStore'
import { useDocumentPreview } from '../hooks/useDocumentPreview'
import { useBulkDocumentActions } from '../hooks/useBulkDocumentActions'
import { useDocumentSearch } from '../hooks/useDocumentSearch'
import { useDocumentSelection } from '../hooks/useDocumentSelection'
import { useDocumentsUrlState } from '../hooks/useDocumentsUrlState'
import type { DocumentUpload } from '../hooks/useDocumentUpload'
import { useLibraryFolderActions } from '../hooks/useLibraryFolderActions'
import DocumentPreviewDialogs from './DocumentPreviewDialogs'
import BulkMetadataDialog from './metadata/BulkMetadataDialog'
import DocumentMetadataPanel from './metadata/DocumentMetadataPanel'
import { CORE_METADATA_FIELDS } from './metadata/metadataValues'
import { statusFilterOptions } from './documentStatusFilter'
import { listLibraryMetadataFields } from '../api/libraryMetadataApi'
import LibraryDocumentBulkActions from './LibraryDocumentBulkActions'
import LibraryDocumentList from './LibraryDocumentList'
import LibraryDocumentsNotices from './LibraryDocumentsNotices'
import LibraryDocumentUploadArea from './LibraryDocumentUploadArea'
import LibraryFolderBreadcrumb from './LibraryFolderBreadcrumb'
import LibraryFolderDialogs from './LibraryFolderDialogs'
import TextRecognitionNotice from './TextRecognitionNotice'
import { fontSize } from '@/shared/theme/tokens'
import EmptyState from '@/shared/ui/states/EmptyState'

export { ACCEPTED_FILE_EXTENSIONS } from '../hooks/useDocumentUpload'

export interface LibraryDocumentsSectionProps {
  libraryId: string
  sourceType: SourceTypeKey
  canManage: boolean
  /** Bumped by the page when an indexing run finishes - reloads the current view in place. */
  refreshToken: number
  /** The library's selected spaces (CONFLUENCE) - resolves a row's space key to its name. */
  confluenceSpaces?: ConfluenceSpaceRef[] | null
  onDocumentsChanged: () => void
  /** UPLOAD: the page's upload, whose pickers the head opens as well. */
  upload: DocumentUpload
}

/**
 * The Reiter „Dokumente" of a Wissensbibliothek: the store wiring, the upload affordances of an
 * UPLOAD library, the folder dialogs and the metadata actions around {@link LibraryDocumentList},
 * which renders the list itself for every source type alike.
 */
export default function LibraryDocumentsSection({
  libraryId,
  sourceType,
  canManage,
  refreshToken,
  confluenceSpaces,
  onDocumentsChanged,
  upload,
}: LibraryDocumentsSectionProps) {
  const documentsByLibrary = useDocumentStore((s) => s.documentsByLibrary)
  const pageStateByLibrary = useDocumentStore((s) => s.pageStateByLibrary)
  const foldersByLibrary = useDocumentStore((s) => s.foldersByLibrary)
  const breadcrumbByLibrary = useDocumentStore((s) => s.breadcrumbByLibrary)
  const isLoading = useDocumentStore((s) => s.isLoading)
  const folderNotFoundMessage = useDocumentStore((s) => s.folderNotFoundMessage)
  const loadDocuments = useDocumentStore((s) => s.loadDocuments)
  const removeDocument = useDocumentStore((s) => s.removeDocument)
  const stopPolling = useDocumentStore((s) => s.stopPolling)
  const reset = useDocumentStore((s) => s.reset)
  const loadStatusCounts = useDocumentStore((s) => s.loadStatusCounts)
  const statusCounts = useDocumentStore((s) => s.statusCountsByLibrary[libraryId])

  const documents = documentsByLibrary[libraryId] ?? []
  const pageState = pageStateByLibrary[libraryId]
  // The backend returns all direct subfolders on every page, so they belong on the first only.
  const isFirstPage = (pageState?.page ?? 0) === 0
  const folders = isFirstPage ? (foldersByLibrary[libraryId] ?? []) : []
  const breadcrumb = breadcrumbByLibrary[libraryId] ?? []
  const isSearchActive = Boolean(pageState?.q)

  const { selectedDocumentIds, setSelectedDocumentIds, toggleSelected, toggleAllVisible } =
    useDocumentSelection(documents)
  const { searchInput, clearSearch, handleSearchChange } = useDocumentSearch(
    libraryId,
    setSelectedDocumentIds,
  )
  const {
    searchParams,
    setSearchParams,
    folderIdParam,
    metadataEnabled,
    missingFieldParam,
    setMissingFieldFilter,
    statusParam,
    invalidStatusParam,
    setStatusFilter,
    navigateToFolder,
  } = useDocumentsUrlState(libraryId, leaveList)
  const folderActions = useLibraryFolderActions(libraryId, folderIdParam, onDocumentsChanged)
  const {
    newFolderDialogOpen,
    setNewFolderDialogOpen,
    renameFolderTarget,
    setRenameFolderTarget,
    handleDeleteFolder,
  } = folderActions

  // ADR-0022, Entscheidung 5: per-parent expansion of the attachment group; an absent key follows
  // the search default (expanded during a search, so attachment hits are visible).
  const [attachmentGroupExpansion, setAttachmentGroupExpansion] = useState<Record<string, boolean>>(
    {},
  )
  const [metadataOpenById, setMetadataOpenById] = useState<Record<string, boolean>>({})
  const [metadataRefreshToken, setMetadataRefreshToken] = useState(0)
  const bulk = useBulkDocumentActions({
    libraryId,
    selectedDocumentIds,
    setSelectedDocumentIds,
    setMetadataRefreshToken,
    onDocumentsChanged,
  })
  const { bulkDialogOpen, setBulkDialogOpen, bulkResult, setBulkResult, handleBulkDone } = bulk
  // Opening the original never touches the store; feedback comes as popups (guidelines 5.9).
  const documentPreview = useDocumentPreview()
  const { openDocument } = documentPreview

  const isUploadLibrary = sourceType === 'UPLOAD'
  // ADR-0018: deleting a connector document does not touch its source, so the next run would add
  // it back; the action is offered for UPLOAD libraries only.
  const canDelete = isUploadLibrary && canManage
  // Folder management is UPLOAD-only, from EDITOR on like uploading.
  const canManageFolders = isUploadLibrary && canManage
  // Document editors may correct metadata for every sourceType: values hang at the document row.
  const canEditMetadata = canManage

  useEffect(() => {
    // The store's errors are not keyed by library; reset so no earlier library's failure shows.
    reset()
    return () => {
      stopPolling(libraryId)
    }
  }, [libraryId, stopPolling, reset])

  // After the reset: the rows per state for filter and head, counted anew when a run finished.
  useEffect(() => {
    void loadStatusCounts(libraryId)
  }, [libraryId, refreshToken, loadStatusCounts])

  // Any way into another list drops the shown one's search and selection, so a Sammelaktion never
  // acts on rows nobody sees any more.
  const listKey = [folderIdParam, missingFieldParam, statusParam].join('|')
  const [shownListKey, setShownListKey] = useState(listKey)
  if (shownListKey !== listKey) {
    setShownListKey(listKey)
    leaveList()
  }

  useEffect(() => {
    // Also reacts to the URL's folder param, which breadcrumbs and folder rows change.
    void loadDocuments(libraryId, {
      page: 0,
      size: DEFAULT_PAGE_SIZE,
      q: '',
      folderId: folderIdParam,
      missingMetadataField: missingFieldParam,
      status: statusParam,
    })
  }, [libraryId, folderIdParam, missingFieldParam, statusParam, loadDocuments])

  // The „ohne …“ filter offers the library's own fields after the core fields.
  const [ownFields, setOwnFields] = useState<Array<[string, string]>>([])
  useEffect(() => {
    if (!metadataEnabled) return
    let cancelled = false
    listLibraryMetadataFields(libraryId)
      .then((response) => {
        if (!cancelled)
          setOwnFields(response.items.map((field) => [field.documentFieldKey, field.label]))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [libraryId, metadataEnabled])

  // A finished run bumps refreshToken: reload the current view. The ref guard keeps other
  // dependency changes from re-firing it.
  const lastRefreshTokenRef = useRef(refreshToken)
  useEffect(() => {
    if (refreshToken === lastRefreshTokenRef.current) return
    lastRefreshTokenRef.current = refreshToken
    void loadDocuments(libraryId, {})
  }, [refreshToken, libraryId, loadDocuments])

  useEffect(() => {
    // loadDocuments already fell back to the root; drop the dead ?folder= param from the URL.
    if (folderNotFoundMessage && folderIdParam) {
      const next = new URLSearchParams(searchParams)
      next.delete('folder')
      setSearchParams(next, { replace: true })
    }
  }, [folderNotFoundMessage, folderIdParam, searchParams, setSearchParams])

  useEffect(() => {
    // An unknown status shows unfiltered, and the URL says so too.
    if (invalidStatusParam) {
      const next = new URLSearchParams(searchParams)
      next.delete('status')
      setSearchParams(next, { replace: true })
    }
  }, [invalidStatusParam, searchParams, setSearchParams])

  // Leaving the shown list (into a folder or the anchor's worklist) drops its search and selection.
  function leaveList() {
    clearSearch()
    setSelectedDocumentIds([])
  }

  function isGroupExpanded(parentId: string): boolean {
    return attachmentGroupExpansion[parentId] ?? isSearchActive
  }

  function toggleAttachmentGroup(parentId: string) {
    setAttachmentGroupExpansion((previous) => ({
      ...previous,
      [parentId]: !(previous[parentId] ?? isSearchActive),
    }))
  }

  function toggleMetadataPanel(documentId: string) {
    setMetadataOpenById((previous) => ({ ...previous, [documentId]: !previous[documentId] }))
  }

  // While the „ohne …“ list is open, a corrected document leaves it.
  function handleMetadataValueChanged() {
    if (missingFieldParam) {
      void loadDocuments(libraryId, {})
    }
  }

  async function handleDelete(document: LibraryDocumentResponse) {
    const confirmed = await confirmAction({
      question: `„${document.fileName}“ löschen?`,
      consequence:
        'Das Dokument verschwindet mit seinen Anhängen aus der Bibliothek; Antworten finden es nicht mehr.',
      confirmLabel: 'Löschen',
      tone: 'danger',
    })
    if (!confirmed) return
    try {
      await removeDocument(libraryId, document.id)
      onDocumentsChanged()
    } catch {
      // The error message is already shown via documentStore.deleteError.
    }
  }

  // Fetched as a Blob: the endpoint needs the Bearer token, which a plain <a href> cannot carry.
  async function handleOpenOriginal(document: LibraryDocumentResponse) {
    await openDocument({
      id: document.id,
      fileName: document.fileName,
      sourceType: document.sourceType,
      sourceUrl: document.sourceUrl,
      sourceEntryUrl: document.sourceEntryUrl,
    })
  }

  // A library without a single document: only the empty state and its one action.
  const filtered = Boolean(pageState?.q || missingFieldParam || statusParam || folderIdParam)
  const libraryEmpty =
    !isLoading &&
    pageState !== undefined &&
    pageState.totalElements === 0 &&
    folders.length === 0 &&
    !filtered

  // role="status" (polite), not the Alert's assertive default (accessibility.md 2.8); it stays
  // when the action emptied the library.
  const bulkOutcome = bulkResult && (
    <Alert
      severity={bulkResult.severity}
      role="status"
      sx={{ mb: 2 }}
      onClose={() => setBulkResult(null)}
    >
      {bulkResult.text}
    </Alert>
  )

  if (libraryEmpty) {
    return (
      <Box sx={{ mb: 5 }}>
        <LibraryDocumentsNotices
          libraryId={libraryId}
          newFolderDialogOpen={newFolderDialogOpen}
          renameFolderTarget={renameFolderTarget}
        />
        <TextRecognitionNotice
          libraryId={libraryId}
          canRelease={canManage}
          refreshToken={refreshToken}
        />
        {bulkOutcome}
        {isUploadLibrary && canManage ? (
          <LibraryDocumentUploadArea upload={upload} />
        ) : (
          <EmptyState
            message={
              isUploadLibrary
                ? 'Noch keine Dokumente. Hochladen kann, wer die Bibliothek verwaltet.'
                : 'Noch keine Dokumente. Sie erscheinen nach der ersten Indizierung der Quelle.'
            }
          />
        )}
        {canManageFolders && <LibraryFolderDialogs folderActions={folderActions} />}
      </Box>
    )
  }

  // Search and filters from eight documents on, or while filtering.
  const searchable = (pageState?.totalElements ?? 0) >= 8 || filtered
  // The status filter answers to the whole library's counts, not the open folder.
  const statusOptions = statusFilterOptions(statusCounts, statusParam)
  const statusFilter =
    statusOptions.length > 0 ? (
      <FilterSelect
        label="Status"
        value={statusParam ?? ''}
        onChange={(value) => setStatusFilter((value || null) as DocumentStatus | null)}
        options={[['', 'Status'], ...statusOptions]}
      />
    ) : null
  const newFolder = canManageFolders ? (
    <Box sx={{ ml: 'auto' }}>
      <TextAction onClick={() => setNewFolderDialogOpen(true)}>Neuer Ordner</TextAction>
    </Box>
  ) : undefined

  const dropTarget =
    isUploadLibrary && canManage
      ? {
          onDragOver: (e: DragEvent<HTMLDivElement>) => {
            e.preventDefault()
            upload.setIsDragActive(true)
          },
          onDragLeave: () => upload.setIsDragActive(false),
          onDrop: upload.handleDrop,
        }
      : {}

  return (
    <Box
      {...dropTarget}
      sx={{
        mb: 5,
        outline: upload.isDragActive ? 2 : 0,
        outlineColor: 'primary.main',
        outlineOffset: 4,
        borderRadius: 1,
      }}
    >
      <LibraryDocumentsNotices
        libraryId={libraryId}
        newFolderDialogOpen={newFolderDialogOpen}
        renameFolderTarget={renameFolderTarget}
      />
      <TextRecognitionNotice
        libraryId={libraryId}
        canRelease={canManage}
        refreshToken={refreshToken}
      />

      {bulkOutcome}

      <LibraryDocumentList
        showSearch={searchable}
        filters={
          searchable ? (
            <>
              {statusFilter}
              {metadataEnabled && (
                <FilterSelect
                  label="Metadaten"
                  value={missingFieldParam ?? ''}
                  onChange={(value) => setMissingFieldFilter(value || null)}
                  options={[
                    ['', 'Metadaten'],
                    ...[
                      ...CORE_METADATA_FIELDS.map((field): [string, string] => [
                        field.key,
                        field.label,
                      ]),
                      ...ownFields,
                    ].map(([key, label]): [string, string] => [key, `ohne ${label}`]),
                  ]}
                />
              )}
              {newFolder}
            </>
          ) : statusFilter || (documents.length === 0 && folders.length === 0) ? (
            <>
              {statusFilter}
              {documents.length === 0 && folders.length === 0 && newFolder}
            </>
          ) : undefined
        }
        // Without a toolbar „Neuer Ordner“ sits in the list's head.
        headAction={
          !searchable && (documents.length > 0 || folders.length > 0) ? newFolder : undefined
        }
        documents={documents}
        folders={folders}
        pageState={pageState}
        isLoading={isLoading}
        confluenceSpaces={confluenceSpaces}
        narrowed={Boolean(searchInput || missingFieldParam || statusParam)}
        onResetFilters={() => {
          if (searchInput) handleSearchChange('')
          if (missingFieldParam || statusParam) setStatusFilter(null)
        }}
        breadcrumb={
          // The Ordnerpfad stands right above the search field, not above the bibliotheksweit
          // Pflege-Anker; empty at the root and during a search (ADR-0020).
          breadcrumb.length > 0 ? (
            <LibraryFolderBreadcrumb breadcrumb={breadcrumb} onOpenFolder={navigateToFolder} />
          ) : undefined
        }
        searchInput={searchInput}
        onSearchChange={handleSearchChange}
        onPageChange={(page) => {
          setSelectedDocumentIds([])
          void loadDocuments(libraryId, { page: page - 1 })
        }}
        selectable={metadataEnabled ? canEditMetadata : canDelete}
        selectedIds={selectedDocumentIds}
        onToggleSelected={toggleSelected}
        onToggleAllVisible={toggleAllVisible}
        onClearSelection={() => setSelectedDocumentIds([])}
        bulkActions={
          // Every single-row action permitted for all selected documents.
          <LibraryDocumentBulkActions
            bulk={bulk}
            selectedDocumentIds={selectedDocumentIds}
            metadataEnabled={metadataEnabled}
            canDelete={canDelete}
          />
        }
        onOpenFolder={navigateToFolder}
        renderFolderActions={
          canManageFolders
            ? (folder) => (
                <RowMenu
                  name={folder.name}
                  items={[
                    { label: 'Umbenennen', onClick: () => setRenameFolderTarget(folder) },
                    {
                      label: 'Löschen',
                      onClick: () => void handleDeleteFolder(folder),
                      danger: true,
                    },
                  ]}
                />
              )
            : undefined
        }
        renderRowActions={
          canDelete
            ? (document) => (
                <RowMenu
                  name={document.fileName}
                  items={[
                    { label: 'Löschen', onClick: () => void handleDelete(document), danger: true },
                  ]}
                />
              )
            : undefined
        }
        metadataOpenById={metadataOpenById}
        onToggleMetadata={toggleMetadataPanel}
        renderMetadataPanel={
          metadataEnabled
            ? (document) => (
                <DocumentMetadataPanel
                  libraryId={libraryId}
                  documentId={document.id}
                  fileName={document.fileName}
                  canEdit={canEditMetadata}
                  refreshToken={metadataRefreshToken}
                  onValueChanged={handleMetadataValueChanged}
                />
              )
            : undefined
        }
        onOpenOriginal={(document) => void handleOpenOriginal(document)}
        isGroupExpanded={isGroupExpanded}
        onToggleAttachmentGroup={toggleAttachmentGroup}
      />

      <DocumentPreviewDialogs preview={documentPreview} />
      {metadataEnabled && bulkDialogOpen && (
        <BulkMetadataDialog
          open
          onClose={() => setBulkDialogOpen(false)}
          libraryId={libraryId}
          documentIds={selectedDocumentIds}
          onDone={handleBulkDone}
        />
      )}

      {canManageFolders && <LibraryFolderDialogs folderActions={folderActions} />}
    </Box>
  )
}

/** A compact filter of the toolbar: a native-looking select with its name as accessible label. */
function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: Array<[string, string]>
}) {
  return (
    <Select
      size="small"
      value={value}
      displayEmpty
      onChange={(e) => onChange(String(e.target.value))}
      inputProps={{ 'aria-label': label }}
      sx={{
        flex: { xs: '1 1 120px', sm: 'none' },
        minWidth: { xs: 0, sm: 150 },
        fontSize: fontSize.text,
      }}
    >
      {options.map(([key, text]) => (
        <MenuItem key={key} value={key}>
          {text}
        </MenuItem>
      ))}
    </Select>
  )
}
