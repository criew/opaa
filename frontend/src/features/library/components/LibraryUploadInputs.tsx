import Typography from '@mui/material/Typography'
import { ACCEPTED_FILE_EXTENSIONS } from '../hooks/useDocumentUpload'
import type { DocumentUpload } from '../hooks/useDocumentUpload'
import { directoryPathFromWebkitRelativePath, filterAcceptedFiles } from '../utils/directoryEntries'

/**
 * The hidden file and folder pickers of an UPLOAD library, once per page, used by „Hochladen“, the
 * empty state and drag and drop; beside them the live region announcing a 429 wait.
 */
export default function LibraryUploadInputs({ upload }: { upload: DocumentUpload }) {
  const {
    fileInputRef,
    folderInputRef,
    clearUploadErrors,
    handleFiles,
    reportSkippedFiles,
    uploadWaitSeconds,
  } = upload
  return (
    <>
      {/* Always rendered, so that screen readers announce the hint when it appears. */}
      <div role="status" aria-live="polite">
        {uploadWaitSeconds !== null && (
          <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>
            Der Server nimmt gerade keine weiteren Uploads an. Der Upload geht in{' '}
            {uploadWaitSeconds === 1 ? 'einer Sekunde' : `${uploadWaitSeconds} Sekunden`}{' '}
            automatisch weiter.
          </Typography>
        )}
      </div>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        hidden
        accept={ACCEPTED_FILE_EXTENSIONS}
        aria-label="Dateien auswählen"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleFiles(Array.from(e.target.files).map((file) => ({ file })))
          }
          e.target.value = ''
        }}
      />
      {/* webkitdirectory is set imperatively on this node (see useDocumentUpload). */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        hidden
        // Browsers do not reliably enforce `accept` for `webkitdirectory`; filterAcceptedFiles does.
        accept={ACCEPTED_FILE_EXTENSIONS}
        aria-label="Ordner auswählen"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            clearUploadErrors()
            const entries = Array.from(e.target.files).map((file) => ({
              file,
              relativePath: directoryPathFromWebkitRelativePath(file.webkitRelativePath),
            }))
            const { accepted, skippedCount } = filterAcceptedFiles(
              entries,
              ACCEPTED_FILE_EXTENSIONS,
            )
            reportSkippedFiles(skippedCount, 0)
            if (accepted.length > 0) {
              void handleFiles(accepted, { skipClear: true })
            }
          }
          e.target.value = ''
        }}
      />
    </>
  )
}
