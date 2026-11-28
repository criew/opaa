import { useEffect, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { useDocumentStore } from '../stores/documentStore'
import { filterAcceptedFiles, resolveDroppedItems } from '../utils/directoryEntries'

// The extensions the backend's DocumentFormats admit, only a hint for the file picker; the backend
// decides. Exported so directoryEntries.test.ts tests against the same list.
export const ACCEPTED_FILE_EXTENSIONS =
  '.csv,.doc,.docx,.eml,.html,.md,.msg,.odp,.ods,.odt,.pdf,.pptx,.txt,.xlsx'

/** The directory portion within a dropped/selected folder tree, e.g. "Protokolle/2026". */
interface UploadEntry {
  file: File
  relativePath?: string
}

/**
 * The upload of an UPLOAD library: pickers, drag and drop, client-side format filter and per-file
 * loop. Each successful upload calls onDocumentsChanged; a failed file goes to
 * documentStore.uploadErrors without stopping the others.
 */
export function useDocumentUpload(
  libraryId: string,
  canManage: boolean,
  onDocumentsChanged: () => void,
) {
  const isUploading = useDocumentStore((s) => s.isUploading)
  const uploadWaitSeconds = useDocumentStore((s) => s.uploadWaitSeconds)
  const uploadNewDocument = useDocumentStore((s) => s.uploadNewDocument)
  const reportUploadError = useDocumentStore((s) => s.reportUploadError)
  const clearUploadErrors = useDocumentStore((s) => s.clearUploadErrors)

  const [isDragActive, setIsDragActive] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  // The folder picker; `webkitdirectory` is set imperatively (see the effect below).
  const folderInputRef = useRef<HTMLInputElement>(null)
  // Ends a running 429 wait once the page leaves this library; unsent files still go out.
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    abortRef.current = controller
    return () => controller.abort()
  }, [libraryId])

  useEffect(() => {
    // `webkitdirectory` and its aliases are missing from React's <input> typings.
    const node = folderInputRef.current
    if (!node) return
    node.setAttribute('webkitdirectory', '')
    node.setAttribute('directory', '')
    node.setAttribute('mozdirectory', '')
  }, [])

  async function handleFiles(entries: UploadEntry[], options?: { skipClear?: boolean }) {
    if (!canManage) return
    // Folder uploads clear uploadErrors themselves before adding their skipped-files summary.
    if (!options?.skipClear) {
      clearUploadErrors()
    }
    const signal = abortRef.current?.signal
    for (const entry of entries) {
      try {
        await uploadNewDocument(libraryId, entry.file, entry.relativePath || undefined, signal)
        onDocumentsChanged()
      } catch {
        // The error is already collected in documentStore.uploadErrors; the loop keeps
        // going, so that an error on one file does not block the others.
      }
    }
  }

  // One collective message for all files skipped client-side.
  function reportSkippedFiles(skippedCount: number, failedCount: number) {
    const parts: string[] = []
    if (skippedCount > 0) {
      parts.push(
        `${skippedCount} ${skippedCount === 1 ? 'Datei wurde' : 'Dateien wurden'} wegen eines nicht unterstützten Formats übersprungen`,
      )
    }
    if (failedCount > 0) {
      parts.push(
        `${failedCount} ${failedCount === 1 ? 'Datei konnte' : 'Dateien konnten'} nicht gelesen werden`,
      )
    }
    if (parts.length > 0) {
      reportUploadError(`${parts.join('; ')}.`)
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setIsDragActive(false)
    clearUploadErrors()
    // webkitGetAsEntry() must be read synchronously, before any await.
    const items = event.dataTransfer.items
    if (items && items.length > 0) {
      resolveDroppedItems(items)
        .then(({ files, failedCount }) => {
          const { accepted, skippedCount } = filterAcceptedFiles(files, ACCEPTED_FILE_EXTENSIONS)
          reportSkippedFiles(skippedCount, failedCount)
          if (accepted.length > 0) {
            void handleFiles(
              accepted.map((r) => ({ file: r.file, relativePath: r.relativePath || undefined })),
              { skipClear: true },
            )
          }
        })
        .catch(() => {
          reportUploadError('Der abgelegte Ordner konnte nicht gelesen werden.')
        })
      return
    }
    if (event.dataTransfer.files.length > 0) {
      const entries = Array.from(event.dataTransfer.files).map((file) => ({ file }))
      const { accepted, skippedCount } = filterAcceptedFiles(entries, ACCEPTED_FILE_EXTENSIONS)
      reportSkippedFiles(skippedCount, 0)
      if (accepted.length > 0) {
        void handleFiles(accepted, { skipClear: true })
      }
    }
  }

  return {
    isUploading,
    uploadWaitSeconds,
    isDragActive,
    setIsDragActive,
    fileInputRef,
    folderInputRef,
    clearUploadErrors,
    handleFiles,
    reportSkippedFiles,
    handleDrop,
  }
}

export type DocumentUpload = ReturnType<typeof useDocumentUpload>
