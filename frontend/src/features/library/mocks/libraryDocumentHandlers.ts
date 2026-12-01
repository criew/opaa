import { http, HttpResponse } from 'msw'
import { GETTING_STARTED_PDF_OUTLINE, GETTING_STARTED_PDF_PAGES, mockPdf } from './mockPdf'
import { mockScanPdf, SCAN_DOCUMENT_IDS, SCAN_PASSAGES } from './mockScanPdf'
import {
  OFFICE_DOCUMENT_IDS,
  officeDocumentContent,
  officeDocumentPassages,
} from './officeDocuments'
import {
  mockLibraries,
  mockLibraryDetails,
  mockLibraryDocuments,
  mockLibraryFolders,
  resetMockLibraryDocuments,
  resetMockLibraryFolders,
} from './libraryFixtures'
import { mockDocumentMetadata, resetMockDocumentMetadata } from './libraryMetadataFixtures'
import type {
  SourceTypeKey,
  DocumentStatus,
  LibraryDocumentResponse,
  LibraryFolderBreadcrumbItem,
  LibraryFolderListItem,
} from '@/shared/api/types'
import { countMockFolderDocuments } from './libraryFolderHandlers'
import { canManageMockLibrary } from './libraryHandlers'

// Mirrors what the registered DocumentFormats admit (DocumentFormat#admittedFormats,
// backend/src/main/java/io/opaa/format) - kept as a literal list here rather than
// importing across the frontend/backend boundary.
const SUPPORTED_DOCUMENT_EXTENSIONS = [
  '.csv',
  '.doc',
  '.docx',
  '.eml',
  '.html',
  '.md',
  '.msg',
  '.odp',
  '.ods',
  '.odt',
  '.pdf',
  '.pptx',
  '.txt',
  '.xlsx',
]
const MAX_UPLOAD_SIZE_BYTES = 50 * 1024 * 1024
const documentPollCounts = new Map<string, number>()
// Upload ids that should resolve to FAILED, not INDEXED, the next time the documents
// GET handler below advances them past PENDING - see the POST handler's isEmptyContent check.
const documentsPendingFailure = new Set<string>()
const EMPTY_CONTENT_ERROR_MESSAGE = 'Aus der Datei konnte kein Text extrahiert werden'

export function resetDocumentMockState() {
  documentPollCounts.clear()
  documentsPendingFailure.clear()
  resetMockLibraryDocuments()
  resetMockLibraryFolders()
  resetMockDocumentMetadata()
}

function listMockSubfolders(libraryId: string, folderId: string | null): LibraryFolderListItem[] {
  return (mockLibraryFolders[libraryId] ?? [])
    .filter((folder) => (folder.parentFolderId ?? null) === folderId)
    .map((folder) => ({
      id: folder.id,
      name: folder.name,
      documentCount: countMockFolderDocuments(libraryId, folder.id),
    }))
}

function buildMockBreadcrumb(
  libraryId: string,
  folderId: string | null,
): LibraryFolderBreadcrumbItem[] {
  const folders = mockLibraryFolders[libraryId] ?? []
  const chain: LibraryFolderBreadcrumbItem[] = []
  let current = folderId
  while (current) {
    const folder = folders.find((f) => f.id === current)
    if (!folder) break
    chain.unshift({ id: folder.id, name: folder.name })
    current = folder.parentFolderId
  }
  return chain
}

// The real backend derives folderPath from the full folder chain (e.g.
// "Protokolle/2026"), not just the immediate folder's own name - reuses buildMockBreadcrumb above
// so the two never drift apart.
//
// Exported so handlers.test.ts can exercise this directly rather than through a real multipart
// upload request: a File/Blob request body hangs indefinitely against msw/node in this project's
// jsdom test environment (see the block comment on the documents describe block in that file).
export function buildMockFolderPath(libraryId: string, folderId: string | null): string | null {
  if (!folderId) return null
  const chain = buildMockBreadcrumb(libraryId, folderId)
  return chain.length > 0 ? chain.map((item) => item.name).join('/') : null
}

// mirrors LibraryFolderService#resolveOrCreateFolderPath - idempotently materializes the
// folder chain a dragged-and-dropped/webkitdirectory-selected upload's folderPath describes,
// relative to baseFolderId, reusing an existing folder of the same name at each level rather than
// creating a duplicate.
//
// Exported for the same reason as buildMockFolderPath above: handlers.test.ts cannot exercise a
// real multipart upload request in this project's jsdom test environment.
// Mirrors LibraryFolderService's MAX_DEPTH - root counts as depth 1.
const MOCK_MAX_FOLDER_DEPTH = 10

export function resolveOrCreateMockFolderPath(
  libraryId: string,
  baseFolderId: string | null,
  folderPath: string,
): { folderId: string | null } | { error: string; status: number } {
  const segments = folderPath.split('/').filter((segment) => segment.trim() !== '')

  // Every segment (and the resulting depth) is validated in this own
  // upfront pass, before any folder is created - mirrors LibraryFolderService#
  // resolveOrCreateFolderPath's identical two-pass structure (validate the whole chain, then
  // materialize it), so an invalid later segment or a depth overrun never leaves an earlier,
  // valid segment's folder behind.
  const names: string[] = []
  let depth = baseFolderId ? buildMockBreadcrumb(libraryId, baseFolderId).length : 0
  for (const rawSegment of segments) {
    const name = rawSegment.trim()
    // Mirrors LibraryFolderService#validatePathSegment: trimmed, no further separator, no
    // relative-path traversal segment.
    if (name.length === 0 || name.length > 255) {
      return { error: 'name darf höchstens 255 Zeichen umfassen', status: 400 }
    }
    if (name.includes('\\')) {
      return { error: 'Ordnername darf kein "\\" enthalten', status: 400 }
    }
    if (name === '..' || name === '.') {
      return { error: 'Ordnername darf nicht ".." oder "." lauten', status: 400 }
    }
    depth += 1
    if (depth > MOCK_MAX_FOLDER_DEPTH) {
      return {
        error: `Die Ordnerstruktur ist zu tief verschachtelt (maximal ${MOCK_MAX_FOLDER_DEPTH} Ebenen)`,
        status: 400,
      }
    }
    names.push(name)
  }

  let parentFolderId = baseFolderId
  for (const name of names) {
    const existing = mockLibraryFolders[libraryId] ?? []
    let folder = existing.find(
      (f) => (f.parentFolderId ?? null) === parentFolderId && f.name === name,
    )
    if (!folder) {
      folder = {
        id: `folder-${crypto.randomUUID().slice(0, 8)}`,
        libraryId,
        parentFolderId,
        name,
        createdAt: new Date().toISOString(),
      }
      mockLibraryFolders[libraryId] = [...existing, folder]
    }
    parentFolderId = folder.id
  }
  return { folderId: parentFolderId }
}

const DOCUMENT_STATUSES: readonly DocumentStatus[] = ['PENDING', 'INDEXED', 'FAILED']

export const libraryDocumentHandlers = [
  http.get('/api/v1/libraries/:libraryId/documents', ({ params, request }) => {
    const libraryId = String(params.libraryId)
    if (!mockLibraryDetails[libraryId]) {
      return HttpResponse.json({ error: 'Bibliothek nicht gefunden' }, { status: 404 })
    }
    const allDocuments = mockLibraryDocuments[libraryId] ?? []
    const url = new URL(request.url)
    // repeated ?status=FAILED&status=PENDING; a bare "status=" restricts nothing
    const statuses = url.searchParams.getAll('status').filter(Boolean)
    // a count (status filter, one row) only reads totalElements and must not count as a poll
    const countOnly = statuses.length > 0 && url.searchParams.get('size') === '1'
    // Simulates the indexing pipeline resolving a freshly uploaded document after a couple of
    // polls, mirroring the INDEXING_POLL_STEPS pattern of the indexing handlers - lets tests exercise the "PENDING
    // until the list refresh settles" acceptance criterion without staying PENDING forever.
    allDocuments.forEach((doc) => {
      if (countOnly || doc.status !== 'PENDING') return
      const pollCount = (documentPollCounts.get(doc.id) ?? 0) + 1
      documentPollCounts.set(doc.id, pollCount)
      if (pollCount >= 2) {
        if (documentsPendingFailure.delete(doc.id)) {
          doc.status = 'FAILED'
          doc.errorMessage = EMPTY_CONTENT_ERROR_MESSAGE
        } else {
          doc.status = 'INDEXED'
          doc.chunkCount = 12
          doc.indexedAt = new Date().toISOString()
        }
      }
    })

    // Mirrors LibraryController#listDocuments / KnowledgeLibraryService#listDocuments: page/
    // size/q query params, a case-insensitive substring match on fileName, and the paged response
    // envelope { items, page, size, totalElements }.
    const q = url.searchParams.get('q')
    const page = Number(url.searchParams.get('page') ?? '0')
    const size = Number(url.searchParams.get('size') ?? '20')
    const folderIdParam = url.searchParams.get('folderId')
    const missingMetadataField = url.searchParams.get('missingMetadataField')
    if (statuses.some((status) => !DOCUMENT_STATUSES.includes(status as DocumentStatus))) {
      return HttpResponse.json({ error: 'Ungültiger Wert für Parameter: status' }, { status: 400 })
    }
    const matchesStatus = (doc: LibraryDocumentResponse) =>
      statuses.length === 0 || statuses.includes(doc.status)
    const matchesQ = (doc: LibraryDocumentResponse) =>
      !q || doc.fileName.toLowerCase().includes(q.toLowerCase())
    // an attachment on a flat page names its parent, which is usually not on it
    const withParentName = (doc: LibraryDocumentResponse): LibraryDocumentResponse =>
      doc.parentDocumentId
        ? {
            ...doc,
            parentFileName:
              allDocuments.find((parent) => parent.id === doc.parentDocumentId)?.fileName ?? null,
          }
        : doc
    const rowPage = (matching: LibraryDocumentResponse[]) =>
      HttpResponse.json({
        items: matching.slice(page * size, page * size + size).map(withParentName),
        page,
        size,
        totalElements: matching.length,
        folderId: null,
        folders: [],
        breadcrumb: [],
      })

    // folderId is validated with or without q, mirroring GET .../folders/{folderId}'s own
    // unknown/foreign-folder 404 (ADR-0020).
    if (
      folderIdParam &&
      !(mockLibraryFolders[libraryId] ?? []).some((folder) => folder.id === folderIdParam)
    ) {
      return HttpResponse.json({ error: 'Ordner nicht gefunden' }, { status: 404 })
    }

    //  (ADR-0022, Entscheidung 5): attachments (parentDocumentId set) never page, sort or
    // count on their own - paging operates on top-level documents, and each returned top-level
    // document brings its complete (transitive) attachment subtree along, right after itself.
    const descendantsOf = (parentId: string): LibraryDocumentResponse[] =>
      allDocuments
        .filter((doc) => doc.parentDocumentId === parentId)
        .flatMap((child) => [child, ...descendantsOf(child.id)])
    const topLevelDocuments = allDocuments.filter((doc) => !doc.parentDocumentId)

    let filtered: typeof allDocuments
    let folders: LibraryFolderListItem[]
    let breadcrumb: LibraryFolderBreadcrumbItem[]
    let responseFolderId: string | null

    if (missingMetadataField) {
      // the Pflege-Anker's list - bibliotheksweit like a search, one entry per document row
      // without a value for the field (a "kein Wert ermittelbar" mark is not empty), attachments
      // in their own right rather than grouped, so the list length equals the anchor's number.
      const isEmptyFor = (doc: LibraryDocumentResponse) =>
        ((mockDocumentMetadata[doc.id] ?? []).find(
          (field) => field.fieldKey === missingMetadataField,
        )?.state ?? 'EMPTY') === 'EMPTY'
      // the anchor only counts indexed rows, so a status filter without INDEXED leaves nothing
      return rowPage(
        allDocuments.filter(
          (doc) =>
            matchesQ(doc) && isEmptyFor(doc) && matchesStatus(doc) && doc.status === 'INDEXED',
        ),
      )
    } else if (statuses.length > 0) {
      // the status filter - bibliotheksweit over document rows like the anchor's list, so
      // totalElements counts every row in those states, attachments included
      return rowPage(allDocuments.filter((doc) => matchesQ(doc) && matchesStatus(doc)))
    } else if (q) {
      // Search is always bibliotheksweit, regardless of folderId (ADR-0020, Entscheidung 4) -
      // folders/breadcrumb stay empty, folderId is echoed back as null. A hit on an attachment's
      // file name surfaces its top-level parent with the whole group.
      const matches = (doc: LibraryDocumentResponse) =>
        doc.fileName.toLowerCase().includes(q.toLowerCase())
      filtered = topLevelDocuments.filter(
        (doc) => matches(doc) || descendantsOf(doc.id).some(matches),
      )
      folders = []
      breadcrumb = []
      responseFolderId = null
    } else {
      responseFolderId = folderIdParam
      filtered = topLevelDocuments.filter((doc) => (doc.folderId ?? null) === responseFolderId)
      folders = listMockSubfolders(libraryId, responseFolderId)
      breadcrumb = buildMockBreadcrumb(libraryId, responseFolderId)
    }
    const items = filtered
      .slice(page * size, page * size + size)
      .flatMap((doc) => [doc, ...descendantsOf(doc.id)])
      .map(withParentName)

    return HttpResponse.json({
      items,
      page,
      size,
      totalElements: filtered.length,
      folderId: responseFolderId,
      folders,
      breadcrumb,
    })
  }),

  http.post('/api/v1/libraries/:libraryId/documents', async ({ params, request }) => {
    const libraryId = String(params.libraryId)
    if (!mockLibraryDetails[libraryId]) {
      return HttpResponse.json({ error: 'Bibliothek nicht gefunden' }, { status: 404 })
    }
    if (!canManageMockLibrary(libraryId)) {
      return HttpResponse.json({ error: 'Kein Zugriff auf diese Bibliothek' }, { status: 403 })
    }
    // Mirrors LibraryDocumentService#requireUploadLibrary (ADR-0018 Entscheidung 1): only a
    // UPLOAD library accepts manually uploaded files - a connector library's content comes
    // exclusively from its own indexing run.
    if (mockLibraryDetails[libraryId]?.sourceType !== 'UPLOAD') {
      return HttpResponse.json(
        {
          error:
            'Diese Bibliothek ist eine Konnektorbibliothek und akzeptiert keine manuellen Uploads',
        },
        { status: 409 },
      )
    }
    const formData = await request.formData()
    const file = formData.get('file')
    if (!(file instanceof File) || file.size === 0) {
      return HttpResponse.json({ error: 'Datei ist erforderlich' }, { status: 400 })
    }
    // an omitted/empty folderId means the library's root, mirroring GET on this same path.
    const folderIdField = formData.get('folderId')
    const folderId = typeof folderIdField === 'string' && folderIdField ? folderIdField : null
    if (
      folderId &&
      !(mockLibraryFolders[libraryId] ?? []).some((folder) => folder.id === folderId)
    ) {
      return HttpResponse.json({ error: 'Ordner nicht gefunden' }, { status: 404 })
    }
    // folderPath (if given) is relative to folderId - its intermediate folders are created
    // idempotently, mirroring LibraryDocumentService#uploadDocument/LibraryFolderService#
    // resolveOrCreateFolderPath.
    const folderPathField = formData.get('folderPath')
    const folderPath = typeof folderPathField === 'string' ? folderPathField : ''
    let effectiveFolderId = folderId
    if (folderPath.trim() !== '') {
      const resolved = resolveOrCreateMockFolderPath(libraryId, folderId, folderPath)
      if ('error' in resolved) {
        return HttpResponse.json({ error: resolved.error }, { status: resolved.status })
      }
      effectiveFolderId = resolved.folderId
    }
    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      return HttpResponse.json(
        {
          error: `Die Datei ist zu groß. Erlaubt sind höchstens ${MAX_UPLOAD_SIZE_BYTES / (1024 * 1024)} MB`,
        },
        { status: 413 },
      )
    }
    const lowerCasedName = file.name.toLowerCase()
    if (!SUPPORTED_DOCUMENT_EXTENSIONS.some((ext) => lowerCasedName.endsWith(ext))) {
      return HttpResponse.json(
        {
          error: `Das Dateiformat wird nicht unterstützt. Erlaubt sind: ${SUPPORTED_DOCUMENT_EXTENSIONS.join(', ')}`,
        },
        { status: 400 },
      )
    }
    // Mirrors DocumentIngestService#processUploadedFileAsync finding no extractable content:
    // the upload endpoint processes off the request thread, so this is no synchronous 422 - the
    // row is returned PENDING like any other upload and only turns FAILED
    // once the (simulated) asynchronous processing below resolves it, with the same German
    // errorMessage the real endpoint records.
    const textContent = await file.text()
    const isEmptyContent = textContent.trim() === ''
    const existing = mockLibraryDocuments[libraryId] ?? []
    // Mirrors LibraryDocumentService#uploadDocument: dedup is scoped per library and keyed on
    // content, approximated here by file name since MSW fixtures do not carry a real checksum.
    if (existing.some((doc) => doc.fileName === file.name)) {
      return HttpResponse.json(
        { error: 'Diese Datei ist bereits in dieser Bibliothek vorhanden' },
        { status: 409 },
      )
    }
    const documentId = `document-${crypto.randomUUID().slice(0, 8)}`
    const document: (typeof existing)[number] = {
      id: documentId,
      fileName: file.name,
      contentType: file.type || null,
      fileSize: file.size,
      status: 'PENDING' as DocumentStatus,
      sourceType: 'UPLOAD' as SourceTypeKey,
      chunkCount: 0,
      indexedAt: null,
      uploadedByUserId: 'mock-user-id',
      folderId: effectiveFolderId,
      folderPath: buildMockFolderPath(libraryId, effectiveFolderId),
    }
    if (isEmptyContent) {
      // Resolved to FAILED, not INDEXED, the next time this document is polled (see the
      // documents GET handler below) - mirrors DocumentIngestService#processUploadedFileAsync
      // finding an empty parse result.
      documentsPendingFailure.add(documentId)
    }
    mockLibraryDocuments[libraryId] = [document, ...existing]
    const detail = mockLibraryDetails[libraryId]
    if (detail) {
      detail.documentCount = (detail.documentCount ?? 0) + 1
    }
    const listEntry = mockLibraries.find((item) => item.id === libraryId)
    if (listEntry) {
      listEntry.documentCount = (listEntry.documentCount ?? 0) + 1
    }
    return HttpResponse.json(document, { status: 201 })
  }),

  // Bulk deletion - every id on its own, successes and failures reported separately.
  http.post('/api/v1/libraries/:libraryId/documents/bulk-delete', async ({ params, request }) => {
    const libraryId = String(params.libraryId)
    const existing = mockLibraryDocuments[libraryId]
    const detail = mockLibraryDetails[libraryId]
    if (!detail || !existing) {
      return HttpResponse.json({ error: 'Bibliothek nicht gefunden' }, { status: 404 })
    }
    if (!canManageMockLibrary(libraryId)) {
      return HttpResponse.json({ error: 'Kein Zugriff auf diese Bibliothek' }, { status: 403 })
    }
    if (detail.sourceType !== 'UPLOAD') {
      return HttpResponse.json(
        { error: 'Diese Bibliothek verwaltet ihren Bestand über ihre Quelle' },
        { status: 409 },
      )
    }
    const body = (await request.json()) as { documentIds?: string[] }
    const requested = [...new Set(body.documentIds ?? [])]
    const deletedDocumentIds: string[] = []
    const failures: { documentId: string; message: string }[] = []
    for (const documentId of requested) {
      const idx = existing.findIndex((doc) => doc.id === documentId)
      if (idx < 0) {
        failures.push({ documentId, message: 'Dokument nicht gefunden' })
        continue
      }
      existing.splice(idx, 1)
      deletedDocumentIds.push(documentId)
    }
    const listEntry = mockLibraries.find((item) => item.id === libraryId)
    for (const target of [detail, listEntry]) {
      if (target && (target.documentCount ?? 0) > 0) {
        target.documentCount = Math.max(0, (target.documentCount ?? 0) - deletedDocumentIds.length)
      }
    }
    return HttpResponse.json({ deletedDocumentIds, failures })
  }),

  http.delete('/api/v1/libraries/:libraryId/documents/:documentId', ({ params }) => {
    const libraryId = String(params.libraryId)
    const documentId = String(params.documentId)
    const existing = mockLibraryDocuments[libraryId]
    if (!mockLibraryDetails[libraryId] || !existing) {
      return HttpResponse.json({ error: 'Bibliothek nicht gefunden' }, { status: 404 })
    }
    if (!canManageMockLibrary(libraryId)) {
      return HttpResponse.json({ error: 'Kein Zugriff auf diese Bibliothek' }, { status: 403 })
    }
    const idx = existing.findIndex((doc) => doc.id === documentId)
    if (idx < 0) {
      return HttpResponse.json({ error: 'Dokument nicht gefunden' }, { status: 404 })
    }
    existing.splice(idx, 1)
    const detail = mockLibraryDetails[libraryId]
    if (detail && (detail.documentCount ?? 0) > 0) {
      detail.documentCount = (detail.documentCount ?? 0) - 1
    }
    const listEntry = mockLibraries.find((item) => item.id === libraryId)
    if (listEntry && (listEntry.documentCount ?? 0) > 0) {
      listEntry.documentCount = (listEntry.documentCount ?? 0) - 1
    }
    return new HttpResponse(null, { status: 204 })
  }),

  // streams a document's original file - mirrors DocumentController's own 404 for a document
  // whose sourceType carries no local file (HTTP_DIRECTORY/RSS_FEED) or that cannot be found across
  // every mocked library at all. UPLOAD/FILESYSTEM answer with a small fake payload plus the same
  // Content-Disposition shape the real endpoint sets, so getDocumentContent's filename parsing has
  // something realistic to exercise against.
  // a document's Textfassung, windowed like DocumentTextService; the cited deck has slides
  http.get('/api/v1/documents/:documentId/text', ({ params, request }) => {
    const documentId = String(params.documentId)
    const known =
      documentId === 'doc-slides' ||
      SCAN_DOCUMENT_IDS.includes(documentId) ||
      OFFICE_DOCUMENT_IDS.includes(documentId) ||
      Object.values(mockLibraryDocuments)
        .flat()
        .some((doc) => doc.id === documentId)
    if (!known) {
      return HttpResponse.json({ error: 'Das Dokument wurde nicht gefunden.' }, { status: 404 })
    }
    return HttpResponse.json(documentText(documentId, request))
  }),

  http.get('/api/v1/documents/:documentId/content', ({ params }) => {
    const documentId = String(params.documentId)
    const office = officeDocumentContent(documentId)
    if (office) return office
    // the scanned PDFs the mocked answer from text recognition cites
    if (SCAN_DOCUMENT_IDS.includes(documentId)) {
      return pdfResponse(
        documentId === 'doc-scan'
          ? 'Verwaltungsgebuehrensatzung_2003_Scan.pdf'
          : 'Gebuehrensatzung_Abschrift_Scan.pdf',
        mockScanPdf(),
      )
    }
    // the PDF the mocked chat answer cites, a real one so the viewer can jump and mark
    if (documentId === 'doc-start') {
      return pdfResponse(
        'getting-started.pdf',
        mockPdf(GETTING_STARTED_PDF_PAGES, GETTING_STARTED_PDF_OUTLINE),
      )
    }
    if (documentId === 'doc-slides') {
      return new HttpResponse(new Blob(['mock pptx content']), {
        status: 200,
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'Content-Disposition': 'attachment; filename="einfuehrung-opaa.pptx"',
        },
      })
    }
    // the Markdown file the mocked chat answer cites, long enough to scroll to its passage
    if (documentId === 'doc-arch') {
      return new HttpResponse(new Blob([ARCHITECTURE_OVERVIEW_MD], { type: 'text/markdown' }), {
        status: 200,
        headers: {
          'Content-Type': 'text/markdown',
          'Content-Disposition': 'inline; filename="architecture-overview.md"',
        },
      })
    }
    const document = Object.values(mockLibraryDocuments)
      .flat()
      .find((doc) => doc.id === documentId)
    if (!document || (document.sourceType !== 'UPLOAD' && document.sourceType !== 'FILESYSTEM')) {
      return HttpResponse.json({ error: 'Dokument nicht gefunden' }, { status: 404 })
    }
    const libraryId = Object.entries(mockLibraryDocuments).find(([, documents]) =>
      documents.includes(document),
    )?.[0]
    if (libraryId && mockLibraryDetails[libraryId]?.erasureRequestedAt) {
      return HttpResponse.json(
        { error: 'Die Bibliothek wird gelöscht', code: 'LIBRARY_BEING_ERASED' },
        { status: 404 },
      )
    }
    const contentType = document.contentType ?? 'application/octet-stream'
    if (contentType === 'application/pdf') {
      return pdfResponse(
        document.fileName,
        mockPdf([[document.fileName, '', 'Inhalt der Beispieldatei.']]),
      )
    }
    return new HttpResponse(new Blob(['mock file content'], { type: contentType }), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `inline; filename="${document.fileName}"`,
      },
    })
  }),
]

/** The mocked „einfuehrung-opaa.pptx“, one passage per slide and two for the cited slide 3. */
const INTRODUCTION_SLIDES: { slide: number; title: string; text: string }[] = [
  { slide: 1, title: 'opaa – Einführung', text: 'open project ai assistant\nStand: Januar 2025' },
  {
    slide: 2,
    title: 'Worum es geht',
    text: 'opaa beantwortet Fragen zu den Unterlagen eines Projekts und belegt jede Aussage mit der Fundstelle im Original.',
  },
  {
    slide: 3,
    title: 'Der Weg einer Frage',
    text: 'Die Frage wird zuerst in eine Suchanfrage übersetzt und mit Synonymen angereichert.',
  },
  {
    slide: 3,
    title: 'Der Weg einer Frage',
    text: 'Eine Frage durchläuft vier Schritte: Suche im Index, Auswahl der besten Abschnitte, Formulierung durch das Sprachmodell und die Antwort mit Belegen.',
  },
  ...Array.from({ length: 10 }, (_, i) => ({
    slide: i + 4,
    title: `Thema ${i + 4}`,
    text: `Folie ${i + 4} vertieft einen Baustein: Indexierung, Rechte, Bibliotheken und Spaces.\nStichpunkte zur Vertiefung im Workshop.`,
  })),
]

/** The first up to 60 characters, cut at a word boundary, as ChunkAnchors writes them. */
function quoteStart(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (normalized.length <= 60) return normalized
  const cut = normalized.slice(0, 61)
  return cut.slice(0, cut.lastIndexOf(' '))
}

/** One passage of a workbook, cut as the tabular format cuts it: context, header, rows. */
function sheetPassage(chunkIndex: number, sheet: string, header: string, rows: string[]) {
  const rowFrom = 2
  const rowTo = rowFrom + rows.length - 1
  return {
    chunkIndex,
    // trimmed at the end like every passage of the index: a last empty cell leaves a bare " |"
    text: [`Blatt: ${sheet} · Tabelle: ${sheet}`, '', header, ...rows].join('\n').trimEnd(),
    location: `Blatt ${sheet} · Zeilen ${rowFrom}–${rowTo}`,
    anchor: { sheet, rowFrom, rowTo, quoteStart: quoteStart(rows[0]) },
  }
}

/** The mocked „anlage-berechnung.xlsx“: two sheets, one passage each. */
const BERECHNUNG_XLSX_PASSAGES = [
  sheetPassage(0, 'Berechnung', 'Position | Menge | Einzelpreis | Summe', [
    'Fassadenbegrünung | 1 | 12.400,00 | 12.400,00',
    'Pflanzgefäße | 8 | 245,00 | 1.960,00',
    'Bewässerung | 1 | 1.150,00 | 1.150,00',
    'Planung | 1 | 900,00 | 900,00',
    'Gesamt |  |  | 16.410,00',
  ]),
  sheetPassage(1, 'Förderung', 'Posten | Satz | Betrag', [
    'Förderfähige Kosten |  | 16.410,00',
    'Zuschuss | 50 % | 8.205,00',
    'Eigenanteil |  | 8.205,00',
    'Bewilligt am | 15.02.2026 | ',
  ]),
]

function documentText(documentId: string, request: Request) {
  const url = new URL(request.url)
  const passages =
    documentId === 'document-posteingang-anhang-2'
      ? BERECHNUNG_XLSX_PASSAGES
      : documentId === 'doc-slides'
        ? INTRODUCTION_SLIDES.map((entry, chunkIndex) => ({
            chunkIndex,
            text: `${entry.title}\n\n${entry.text}`,
            location: `Folie ${entry.slide}`,
            anchor: {
              slide: entry.slide,
              quoteStart: quoteStart(entry.text),
            },
          }))
        : OFFICE_DOCUMENT_IDS.includes(documentId)
          ? officeDocumentPassages(documentId)
          : SCAN_DOCUMENT_IDS.includes(documentId)
            ? SCAN_PASSAGES.map((passage) => ({ ...passage, anchor: null }))
            : [0, 1, 2].map((chunkIndex) => ({
                chunkIndex,
                text: `Abschnitt ${chunkIndex + 1} der Beispieldatei.`,
                location: null,
                anchor: null,
              }))
  const first = 0
  const last = passages.length - 1
  const from = Number(url.searchParams.get('from') ?? first)
  const to = Math.min(Number(url.searchParams.get('to') ?? from + 39), from + 39)
  // one outline entry where a slide or a sheet begins, as the index reads it from the anchors
  const sectionOf = (anchor: { slide?: number; sheet?: string } | null) =>
    anchor?.sheet ?? (anchor?.slide != null ? `Folie ${anchor.slide}` : null)
  const sections =
    url.searchParams.get('sections') === 'true'
      ? passages.flatMap((passage, index) => {
          const label = sectionOf(passage.anchor)
          return label != null && label !== sectionOf(passages[index - 1]?.anchor ?? null)
            ? [{ chunkIndex: passage.chunkIndex, label, level: 1 }]
            : []
        })
      : []
  return {
    documentId,
    fileName:
      documentId === 'doc-slides'
        ? 'einfuehrung-opaa.pptx'
        : documentId === 'document-posteingang-anhang-2'
          ? 'anlage-berechnung.xlsx'
          : 'dokument',
    firstChunkIndex: first,
    lastChunkIndex: last,
    passages: passages.filter((passage) => passage.chunkIndex >= from && passage.chunkIndex <= to),
    sections,
    sectionsTruncated: false,
  }
}

function pdfResponse(fileName: string, pdf: Uint8Array<ArrayBuffer>) {
  return new HttpResponse(new Blob([pdf], { type: 'application/pdf' }), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${fileName}"`,
    },
  })
}

/** The mocked „architecture-overview.md“; the chat answer cites its query section (chunk 3). */
const ARCHITECTURE_OVERVIEW_MD = [
  '# Architektur',
  '',
  '## Module',
  '',
  'opaa besteht aus drei Modulen: **api**, **indexing** und **query**.',
  '',
  ...Array.from({ length: 12 }, (_, i) => [
    `Absatz ${i + 1} zur Modulstruktur und ihren Grenzen.`,
    '',
  ]).flat(),
  '',
  '## Query-Pipeline',
  '',
  'Das Modul **query** beantwortet Fragen über RAG: Es sucht passende Abschnitte im Suchindex,',
  'ordnet sie neu und lässt das Sprachmodell eine Antwort mit Belegen formulieren.',
  '',
  ...Array.from({ length: 12 }, (_, i) => [
    `Absatz ${i + 1} zu Betrieb und Überwachung.`,
    '',
  ]).flat(),
].join('\n')
