import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import IconButton from '@mui/material/IconButton'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import { useFeatureEnabled } from '@/shared/session/useFeatureEnabled'
import RecognizedTextNotice from '@/shared/ui/RecognizedTextNotice'
import { isRecognizedText } from '@/shared/utils/recognizedText'
import { visibleChunkMetadata } from '@/features/library'
import { getSearchChunk } from '../api/searchAdminApi'
import { formatMetadataValue } from '../utils/searchAdminLabels'
import ChunkContent from './ChunkContent'
import { fontSize } from '@/shared/theme/tokens'
import ViewDialog from '@/shared/ui/dialog/ViewDialog'
import AdminList, { ListText } from '@/shared/ui/list/AdminList'
import LoadingState from '@/shared/ui/states/LoadingState'
import { useLoad } from '@/shared/hooks/useLoad'

const CHUNK_DIALOG_TITLE_ID = 'chunk-preview-title'

/**
 * Lazy chunk preview: nothing is fetched until a row's "Chunk anzeigen" is clicked, and the fetched
 * text leaves the DOM with the dialog rather than lingering hidden.
 */
export default function ChunkPreviewDialog({
  chunkId,
  onClose,
}: {
  chunkId: string | null
  onClose: () => void
}) {
  // Only the answer for the requested id is shown, so a stale result never shows under a new one.
  const { data, error } = useLoad(
    chunkId == null ? null : () => getSearchChunk(chunkId),
    [chunkId],
    {
      fallback: 'Chunk konnte nicht geladen werden',
    },
  )
  const chunk = data ?? null

  const metadataEnabled = useFeatureEnabled('metadata')
  const metadataEntries = chunk ? visibleChunkMetadata(chunk.metadata, metadataEnabled) : []

  return (
    <ViewDialog
      open={chunkId != null}
      onClose={onClose}
      width="editor"
      titleId={CHUNK_DIALOG_TITLE_ID}
      title="Chunk-Vorschau"
    >
      {error && <Alert severity="error">{error}</Alert>}
      {!error && !chunk && <LoadingState shape="lines" count={6} />}
      {chunk && (
        <Stack spacing={2}>
          <Box>
            <Typography variant="body2">
              Dokument: <strong>{chunk.documentTitle ?? '—'}</strong>
            </Typography>
            <Typography variant="body2">Bibliothek: {chunk.libraryName ?? '—'}</Typography>
            <Typography variant="body2">Chunk-Index: {chunk.chunkIndex ?? '—'}</Typography>
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
              <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>
                Chunk-ID: <code>{chunk.chunkId}</code>
              </Typography>
              <IconButton
                size="small"
                aria-label="Chunk-ID kopieren"
                onClick={() => void navigator.clipboard?.writeText(chunk.chunkId).catch(() => {})}
              >
                <ContentCopyIcon fontSize="inherit" />
              </IconButton>
            </Stack>
          </Box>
          <Box>
            <Typography component="h3" sx={{ fontSize: fontSize.text, fontWeight: 600, mb: 0.5 }}>
              Inhalt
            </Typography>
            {isRecognizedText(chunk.metadata.anchor) && (
              <Box sx={{ mb: 0.75 }}>
                <RecognizedTextNotice size="text" />
              </Box>
            )}
            <ChunkContent content={chunk.content} />
          </Box>
          <Box>
            <Typography component="h3" sx={{ fontSize: fontSize.text, fontWeight: 600, mb: 0.5 }}>
              Metadaten
            </Typography>
            {metadataEntries.length === 0 ? (
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                Zu diesem Chunk sind keine Metadaten gespeichert.
              </Typography>
            ) : (
              <AdminList
                label="Chunk-Metadaten"
                rows={metadataEntries}
                rowKey={([key]) => key}
                rowLabel={([key]) => key}
                columns={[
                  {
                    id: 'key',
                    head: 'Feld',
                    width: '30%',
                    cell: ([key]) => <ListText mono>{key}</ListText>,
                  },
                  {
                    id: 'value',
                    head: 'Wert',
                    wrap: true,
                    cell: ([, value]) => formatMetadataValue(value),
                  },
                ]}
              />
            )}
          </Box>
        </Stack>
      )}
    </ViewDialog>
  )
}
