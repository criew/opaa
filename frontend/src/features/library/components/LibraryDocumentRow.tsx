import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import Chip from '@mui/material/Chip'
import IconButton from '@mui/material/IconButton'
import Link from '@mui/material/Link'
import Stack from '@mui/material/Stack'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import AttachFileIcon from '@mui/icons-material/AttachFile'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import type { ReactNode } from 'react'
import type { LibraryDocumentResponse } from '@/shared/api/types'
import { formatFileSize } from '@/shared/utils/labels'
import StateDot from '@/shared/ui/StateDot'
import { fontSize, iconSize } from '@/shared/theme/tokens'
import { formatDateTime } from '@/shared/utils/formatDate'
import { DOCUMENT_STATUS_WORDS } from './indexingLabels'
import { sourceRegistration } from './sources/registry'

function formatIndexedAt(indexedAt: string | null | undefined): string {
  return formatDateTime(indexedAt)
}

/**
 * A document's state as dot and word, like a run's: „indiziert“ quiet without a dot, a failure
 * with its reason one focus away (guidelines 5.5).
 */
function DocumentStatusMark({ document }: { document: LibraryDocumentResponse }) {
  const label = DOCUMENT_STATUS_WORDS[document.status]
  if (document.status === 'INDEXED') {
    return (
      <Typography
        component="span"
        sx={{ fontSize: fontSize.text, color: 'text.secondary', minWidth: 112 }}
      >
        {label}
      </Typography>
    )
  }
  const mark = (
    <Box component="span" tabIndex={document.errorMessage ? 0 : undefined} sx={{ minWidth: 112 }}>
      <StateDot tone={document.status === 'FAILED' ? 'error' : 'neutral'} label={label} />
    </Box>
  )
  return document.status === 'FAILED' && document.errorMessage ? (
    <Tooltip title={document.errorMessage}>{mark}</Tooltip>
  ) : (
    mark
  )
}

/** Where a connector document comes from: its space and page, or its address. */
function originOf(
  document: LibraryDocumentResponse,
  names: Map<string, string | null | undefined>,
): string | null {
  if (document.sourceContainerKey) {
    const noun = sourceRegistration(document.sourceType)?.containerLabel ?? 'Bereich'
    return `${noun}: ${names.get(document.sourceContainerKey) ?? document.sourceContainerKey}${document.sourceHierarchyPath ? ` · ${document.sourceHierarchyPath}` : ''}`
  }
  return document.sourceEntryUrl ?? document.sourceUrl ?? null
}

interface LibraryDocumentRowProps {
  document: LibraryDocumentResponse
  /** The attachments grouped under this top-level row; empty for an attachment or a flat list. */
  attachments?: LibraryDocumentResponse[]
  /** The parent's name, for an attachment listed on its own (search hit). */
  viaFileName?: string | null
  selectable: boolean
  selected: boolean
  onToggleSelected: (documentId: string) => void
  /** Container keys (a Confluence space) to their names, for the origin in the name's tooltip. */
  containerNames: Map<string, string | null | undefined>
  expanded: boolean
  onToggleAttachmentGroup: (parentId: string) => void
  /** Absent while metadata is switched off (ADR-0044): the row then offers no panel. */
  renderMetadataPanel?: (document: LibraryDocumentResponse) => ReactNode
  metadataOpen: boolean
  onToggleMetadata?: (documentId: string) => void
  onOpenFolder: (folderId: string | null) => void
  onOpenOriginal: (document: LibraryDocumentResponse) => void
  renderRowActions?: (document: LibraryDocumentResponse) => ReactNode
}

/** One document of the list: name, location line, state and its actions, then its metadata. */
export default function LibraryDocumentRow({
  document,
  attachments = [],
  viaFileName,
  selectable,
  selected,
  onToggleSelected,
  containerNames,
  expanded,
  onToggleAttachmentGroup,
  renderMetadataPanel,
  metadataOpen,
  onToggleMetadata,
  onOpenFolder,
  onOpenOriginal,
  renderRowActions,
}: LibraryDocumentRowProps) {
  const isAttachment = Boolean(document.parentDocumentId)
  // The toggle's accessible name starts with this visible text, for voice control.
  const attachmentCount = `${attachments.length} ${attachments.length === 1 ? 'Anhang' : 'Anhänge'}`
  return (
    <>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: { xs: 1, sm: 2 },
          px: { xs: 0.5, sm: 1.5 },
          py: isAttachment ? 1 : 1.25,
        }}
      >
        {!selectable && <Box aria-hidden sx={{ width: 28, flex: 'none' }} />}
        {selectable && (
          <Checkbox
            size="small"
            checked={selected}
            onChange={() => onToggleSelected(document.id)}
            slotProps={{ input: { 'aria-label': `Dokument ${document.fileName} auswählen` } }}
            sx={{ p: 0.5 }}
          />
        )}
        <Stack spacing={0.25} sx={{ minWidth: 0, flexGrow: 1 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
            {isAttachment && <AttachFileIcon sx={{ fontSize: iconSize.sm }} color="action" />}
            <Typography
              noWrap
              title={[document.fileName, originOf(document, containerNames)]
                .filter(Boolean)
                .join('\n')}
              sx={{
                fontWeight: isAttachment ? 500 : 600,
                fontSize: isAttachment ? fontSize.text : fontSize.text,
              }}
            >
              {document.fileName}
            </Typography>
            {isAttachment && <Chip label="Anhang" size="small" variant="outlined" />}
          </Stack>
          {/* One line under the name: location (search hits), size, sections, date; the origin
              stands in the name's tooltip. */}
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {viaFileName && `Anhang von ${viaFileName} · `}
            {document.folderPath && (
              <>
                <Link
                  component="button"
                  underline="hover"
                  onClick={() => onOpenFolder(document.folderId ?? null)}
                >
                  {document.folderPath}
                </Link>
                {' · '}
              </>
            )}
            {formatFileSize(document.fileSize)}
            {/* Sections and date only for indexed documents. */}
            {document.status === 'INDEXED' && (
              <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                {` · ${document.chunkCount} ${document.chunkCount === 1 ? 'Abschnitt' : 'Abschnitte'} · ${formatIndexedAt(document.indexedAt)}`}
              </Box>
            )}
            {/* Below 600 px the state joins this line instead of its own column. */}
            <Box
              component="span"
              sx={{ display: { xs: 'inline-flex', sm: 'none' }, ml: 1, verticalAlign: 'top' }}
            >
              {document.status === 'INDEXED' ? (
                DOCUMENT_STATUS_WORDS.INDEXED
              ) : (
                <StateDot
                  tone={document.status === 'FAILED' ? 'error' : 'neutral'}
                  label={DOCUMENT_STATUS_WORDS[document.status]}
                />
              )}
            </Box>
          </Typography>
          {attachments.length > 0 && (
            <Box>
              <Button
                size="small"
                onClick={() => onToggleAttachmentGroup(document.id)}
                aria-expanded={expanded}
                aria-label={`${attachmentCount} von ${document.fileName} ${expanded ? 'verbergen' : 'anzeigen'}`}
                startIcon={expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
              >
                {attachmentCount}
              </Button>
            </Box>
          )}
        </Stack>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
          <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
            <DocumentStatusMark document={document} />
          </Box>
          {renderMetadataPanel && (
            <Tooltip title={metadataOpen ? 'Metadaten verbergen' : 'Metadaten anzeigen'}>
              <IconButton
                sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
                aria-label={`Metadaten von ${document.fileName} ${metadataOpen ? 'verbergen' : 'anzeigen'}`}
                aria-expanded={metadataOpen}
                size="small"
                color={metadataOpen ? 'primary' : 'default'}
                onClick={() => onToggleMetadata?.(document.id)}
              >
                <InfoOutlinedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          <Tooltip title="Original öffnen">
            <IconButton
              aria-label={`Original von ${document.fileName} öffnen`}
              size="small"
              onClick={() => onOpenOriginal(document)}
            >
              <OpenInNewIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {renderRowActions?.(document)}
        </Stack>
      </Box>
      {metadataOpen && renderMetadataPanel?.(document)}
    </>
  )
}
