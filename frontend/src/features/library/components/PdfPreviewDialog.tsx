import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react'
import type { PdfViewerProps } from './PdfViewer'
import Button from '@mui/material/Button'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import type { PdfPreviewResult } from '../utils/documentContent'
import { downloadBlob, openInBrowserViewer } from '../utils/documentContent'
import DownloadOriginalButton from './DownloadOriginalButton'
import ReadingModeDialog from '@/shared/ui/dialog/ReadingModeDialog'
import { backLabel } from './documentView/backLabel'
import LoadingState from '@/shared/ui/states/LoadingState'

// pdf.js loads only when a PDF is opened; a chunk that fails to load falls back to the browser
// viewer.
const PdfViewer = lazy<ComponentType<PdfViewerProps>>(() =>
  import('./PdfViewer').catch(() => ({ default: ViewerUnavailable })),
)

function ViewerUnavailable({ onError }: PdfViewerProps) {
  useEffect(() => onError(new Error('PDF viewer could not be loaded')), [onError])
  return null
}

const TITLE_ID = 'pdf-preview-title'

interface PdfPreviewDialogProps {
  /** `null` keeps the dialog closed. */
  preview: PdfPreviewResult | null
  onClose: () => void
}

/**
 * „Dokument öffnen“ for a PDF: the app's own viewer on the cited page with the passage marked
 * (ADR-0062 anchor). If pdf.js cannot show the file, the browser viewer is offered behind a click,
 * as a late popup would be blocked.
 */
export default function PdfPreviewDialog({ preview, onClose }: PdfPreviewDialogProps) {
  const [data, setData] = useState<{ blob: Blob; buffer: ArrayBuffer } | null>(null)
  const [failedBlob, setFailedBlob] = useState<Blob | null>(null)

  useEffect(() => {
    if (!preview) return
    let cancelled = false
    void preview.blob.arrayBuffer().then((buffer) => {
      if (!cancelled) setData({ blob: preview.blob, buffer })
    })
    return () => {
      cancelled = true
      // A closed dialog holds no copy of the file.
      setData(null)
    }
  }, [preview])

  function openInBrowser() {
    if (preview) openInBrowserViewer(preview.blob)
    onClose()
  }

  const failed = preview != null && failedBlob === preview.blob
  const buffer = preview && data?.blob === preview.blob ? data.buffer : null
  return (
    <ReadingModeDialog
      open={preview != null}
      onClose={onClose}
      backLabel={backLabel(preview?.anchor)}
      titleId={TITLE_ID}
      title={preview?.fileName}
      titleActions={
        preview && (
          <DownloadOriginalButton onDownload={() => downloadBlob(preview.blob, preview.fileName)} />
        )
      }
    >
      {failed ? (
        <Box
          role="alert"
          sx={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'flex-start', p: 3 }}
        >
          <Typography>Dieses PDF kann hier nicht angezeigt werden.</Typography>
          <Button variant="contained" onClick={openInBrowser}>
            Im Browser öffnen
          </Button>
        </Box>
      ) : buffer ? (
        <Suspense
          fallback={
            <Box sx={{ p: 3 }}>
              <LoadingState shape="block" />
            </Box>
          }
        >
          <PdfViewer
            data={buffer}
            anchor={preview?.anchor}
            contentSha256={preview?.contentSha256}
            documentId={preview?.documentId}
            chunkIndex={preview?.chunkIndex}
            onError={() => setFailedBlob(preview?.blob ?? null)}
          />
        </Suspense>
      ) : (
        <Box sx={{ p: 3 }}>
          <LoadingState shape="block" />
        </Box>
      )}
    </ReadingModeDialog>
  )
}
