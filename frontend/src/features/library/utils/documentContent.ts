import type { ChunkAnchor } from '@/shared/api/types'
import { getDocumentContent } from '../api/libraryApi'

/** A document whose Textfassung „Dokument öffnen“ shows, and the cited passage in it. */
export interface TextVersionPreview {
  documentId: string
  fileName: string
  /** The cited passage; without one the Textfassung opens at its beginning. */
  chunkIndex?: number | null
  /** The cited passage's anchor as the citation recorded it. */
  anchor?: ChunkAnchor | null
}

// Turns a documentId into a rendered, downloaded or previewed file for the document list, the
// citation deep link and the Belegfenster; the endpoint is Bearer-authenticated (ADR-0005).

// The only content types opened inline as a blob: URL in a new tab. That tab runs in this app's
// origin without the endpoint's CSP, so the list is exact: nothing that can carry script (SVG,
// XHTML, any +xml, HTML). Everything else is downloaded.
const PREVIEWABLE_CONTENT_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
])

// Markdown and plain text render client-side in DocumentTextPreviewDialog: MarkdownRenderer passes
// no raw HTML, makes only allowed http(s) links clickable and never loads images.
const TEXT_PREVIEWABLE_CONTENT_TYPES = ['text/markdown', 'text/plain']

// `blob.text()` reads the whole file; uploads may reach 50 MB, which could freeze the tab. Larger
// text originals fall back to the download (see {@link isTooLargeForTextPreview}).
export const TEXT_PREVIEW_MAX_BYTES = 2 * 1024 * 1024

// `blob.type` may carry parameters (`image/png; charset=binary`); checks compare type/subtype only.
function contentTypeEssence(contentType: string): string {
  return contentType.split(';')[0].trim().toLowerCase()
}

function isPreviewable(contentType: string): boolean {
  return PREVIEWABLE_CONTENT_TYPES.has(contentTypeEssence(contentType))
}

function isPdf(contentType: string): boolean {
  return contentTypeEssence(contentType) === 'application/pdf'
}

function isTextPreviewable(contentType: string): boolean {
  return TEXT_PREVIEWABLE_CONTENT_TYPES.includes(contentTypeEssence(contentType))
}

function isTooLargeForTextPreview(sizeBytes: number): boolean {
  return sizeBytes > TEXT_PREVIEW_MAX_BYTES
}

// Exported so tests can advance fake timers by exactly this delay.
export const OBJECT_URL_REVOKE_DELAY_MS = 60_000

// Office formats, spreadsheets and mail open as their indexed text (DocumentTextVersionDialog),
// decided by file name, so the original is not fetched just to learn it has no preview.
const TEXT_VERSION_EXTENSIONS = new Set([
  'doc',
  'docx',
  'odt',
  'rtf',
  'ppt',
  'pptx',
  'odp',
  'xls',
  'xlsx',
  'ods',
  'csv',
  'eml',
  'msg',
  'htm',
  'html',
])

/** Whether „Dokument öffnen“ shows `fileName`'s Textfassung rather than fetching the original. */
export function opensAsTextVersion(fileName: string): boolean {
  const dot = fileName.lastIndexOf('.')
  return dot >= 0 && TEXT_VERSION_EXTENSIONS.has(fileName.slice(dot + 1).toLowerCase())
}

function triggerDownload(objectUrl: string, fileName: string) {
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = fileName
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

/**
 * What {@link openDocumentContent} did with the file, so the caller renders the preview or shows
 * visible feedback for a started download.
 */
export type OpenDocumentContentResult =
  BlobPreviewResult | PdfPreviewResult | TextPreviewResult | DownloadResult

interface BlobPreviewResult {
  kind: 'blob-preview'
}

/** A PDF for the app's own viewer (PdfPreviewDialog), with where to jump in it. */
export interface PdfPreviewResult {
  kind: 'pdf-preview'
  fileName: string
  blob: Blob
  /** As {@link TextPreviewResult.anchor}: `null` is a citation without a stored anchor. */
  anchor?: ChunkAnchor | null
  /** SHA-256 of the original as indexed when the citation was made. */
  contentSha256?: string | null
  /** The cited document and passage, for the recognized text a scan shows beside it. */
  documentId?: string
  chunkIndex?: number | null
}

export interface TextPreviewResult {
  kind: 'text-preview'
  fileName: string
  /** The Content-Type essence (`text/markdown` or `text/plain`): Markdown or plain rendering. */
  contentType: string
  content: string
  /** The original as fetched, so the dialog's download hands out its exact bytes. */
  blob: Blob
  /** Where the cited passage sits; `null` is a citation without a stored anchor (the preview says
   *  so), `undefined` no citation at all. */
  anchor?: ChunkAnchor | null
}

export interface DownloadResult {
  kind: 'download'
  fileName: string
  /** Set when a text original was downloaded only for exceeding {@link TEXT_PREVIEW_MAX_BYTES}. */
  reason?: 'too-large-for-preview'
}

/**
 * Loads a document's original: a PDF for the app's viewer, PNG/JPEG/GIF/WebP in a new tab, text
 * for the preview dialog, anything else downloaded; decided by content type only. The object URL
 * is revoked after {@link OBJECT_URL_REVOKE_DELAY_MS}, also on failure.
 */
export async function openDocumentContent(
  documentId: string,
  fallbackFileName: string,
): Promise<OpenDocumentContentResult> {
  const { blob, fileName } = await getDocumentContent(documentId)
  const resolvedFileName = fileName ?? fallbackFileName

  // A text original above TEXT_PREVIEW_MAX_BYTES is downloaded instead of read in full.
  if (isTextPreviewable(blob.type) && !isTooLargeForTextPreview(blob.size)) {
    return {
      kind: 'text-preview',
      fileName: resolvedFileName,
      contentType: contentTypeEssence(blob.type),
      content: await blob.text(),
      blob,
    }
  }

  if (isPdf(blob.type)) {
    return { kind: 'pdf-preview', fileName: resolvedFileName, blob }
  }

  const objectUrl = URL.createObjectURL(blob)
  const previewable = isPreviewable(blob.type)
  try {
    if (previewable) {
      window.open(objectUrl, '_blank', 'noopener,noreferrer')
    } else {
      triggerDownload(objectUrl, resolvedFileName)
    }
  } catch (err) {
    URL.revokeObjectURL(objectUrl)
    throw err
  }

  setTimeout(() => URL.revokeObjectURL(objectUrl), OBJECT_URL_REVOKE_DELAY_MS)
  if (previewable) {
    return { kind: 'blob-preview' }
  }
  return {
    kind: 'download',
    fileName: resolvedFileName,
    reason: isTextPreviewable(blob.type) ? 'too-large-for-preview' : undefined,
  }
}

/**
 * Opens `blob` in the browser's own viewer in a new tab - the fallback when the app's PDF viewer
 * cannot show a file. A type outside {@link PREVIEWABLE_CONTENT_TYPES} is never opened. The object
 * URL is revoked after {@link OBJECT_URL_REVOKE_DELAY_MS}.
 */
export function openInBrowserViewer(blob: Blob) {
  if (!isPreviewable(blob.type)) {
    return
  }
  const objectUrl = URL.createObjectURL(blob)
  try {
    window.open(objectUrl, '_blank', 'noopener,noreferrer')
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), OBJECT_URL_REVOKE_DELAY_MS)
  }
}

/** Saves `blob` under `fileName`; the object URL is revoked after {@link OBJECT_URL_REVOKE_DELAY_MS}. */
export function downloadBlob(blob: Blob, fileName: string) {
  const objectUrl = URL.createObjectURL(blob)
  try {
    triggerDownload(objectUrl, fileName)
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), OBJECT_URL_REVOKE_DELAY_MS)
  }
}

/**
 * Fetches a document's original and saves it, whatever its type - the „Original herunterladen“
 * of a view that has not fetched the file itself. Returns the file name it was saved under.
 */
export async function downloadDocumentContent(
  documentId: string,
  fallbackFileName: string,
): Promise<string> {
  const { blob, fileName } = await getDocumentContent(documentId)
  const resolvedFileName = fileName ?? fallbackFileName
  downloadBlob(blob, resolvedFileName)
  return resolvedFileName
}
