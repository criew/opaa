import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import Typography from '@mui/material/Typography'
import { alpha } from '@mui/material/styles'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined'
import RecognizedTextNotice from '@/shared/ui/RecognizedTextNotice'
import { hasOwnOriginal } from '@/features/library'
import { focusRingWidthPx, fontFamily, fontSize, iconSize } from '@/shared/theme/tokens'
import { freezeNotice, type EvidenceDoc } from './evidenceDocs'

interface EvidenceDocRowProps {
  doc: EvidenceDoc
  /** The row's element id; only a cited row has one, the target of its footnotes. */
  rowId: string | undefined
  /** A clicked footnote points at the row: it is marked and takes the focus. */
  focused: boolean
  /** The document whose original is being downloaded; its download links are locked meanwhile. */
  downloading: string | null
  onOpen: () => void
  onDownload: () => void
}

/** One Beleg: numbers, document, Fundorte, marks and the ways to open or download the original. */
export default function EvidenceDocRow({
  doc,
  rowId,
  focused,
  downloading,
  onOpen,
  onDownload,
}: EvidenceDocRowProps) {
  return (
    <Box
      id={rowId}
      data-testid="evidence-doc"
      data-file={doc.fileName}
      data-cited={doc.cited ? 'true' : 'false'}
      data-citation-valid={doc.citationValid ? 'true' : 'false'}
      data-focused={focused ? 'true' : undefined}
      aria-current={focused ? 'true' : undefined}
      tabIndex={focused ? -1 : undefined}
      sx={(theme) => ({
        // Full-bleed rows, so the mark of a footnote's Beleg spans the panel's width.
        mx: -2.5,
        px: 2.5,
        py: 1.25,
        borderBottom: 1,
        borderColor: 'divider',
        scrollMarginBlock: theme.spacing(2),
        ...(focused && {
          bgcolor: alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.16 : 0.07),
          boxShadow: `inset 3px 0 0 ${theme.palette.primary.main}`,
        }),
        // Inset: the panel scrolls and would clip a ring outside the full-bleed row.
        '&:focus-visible': { outlineOffset: `-${focusRingWidthPx}px` },
      })}
    >
      <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1 }}>
        {doc.numbers.length > 0 && (
          <Typography
            component="span"
            sx={{
              flex: 'none',
              fontFamily: fontFamily.mono,
              fontSize: fontSize.label,
              fontWeight: 600,
              color: 'primary.main',
            }}
          >
            {doc.numbers.join('·')}
          </Typography>
        )}
        {/* An uncited row steps back by colour role, not opacity, so every text keeps
          its contrast (guidelines 2.3). */}
        <Typography
          component="span"
          noWrap
          sx={{
            fontSize: fontSize.text,
            fontWeight: 500,
            color: doc.cited ? 'text.primary' : 'text.secondary',
          }}
        >
          {doc.fileName}
        </Typography>
        {!doc.cited && (
          <Typography component="span" sx={{ fontSize: fontSize.label, color: 'text.secondary' }}>
            geprüft, nicht zitiert
          </Typography>
        )}
        {doc.privateSource && (
          <Box
            component="span"
            data-testid="source-private"
            title="Aus Ihrer privaten Bibliothek – nur Sie sehen diese Quelle"
            sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, flex: 'none' }}
          >
            <LockOutlinedIcon aria-hidden sx={{ fontSize: iconSize.xs, color: 'text.secondary' }} />
            <Typography component="span" sx={{ fontSize: fontSize.label, color: 'text.secondary' }}>
              Private Quelle
            </Typography>
          </Box>
        )}
        {!doc.citationValid && (
          // The signal colour is in the icon (error.main, above 3:1 in both schemes), the
          // text runs in text.secondary (design guidelines 2.3).
          <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
            <ReportProblemOutlinedIcon sx={{ fontSize: iconSize.xs, color: 'error.main' }} />
            <Typography component="span" sx={{ fontSize: fontSize.label, color: 'text.secondary' }}>
              Beleg nicht bestätigt
            </Typography>
          </Box>
        )}
      </Box>
      {/* Where in the document the cited passages sit. */}
      {doc.locations.length > 0 && (
        <Typography
          component="span"
          data-testid="source-location"
          sx={{
            display: 'block',
            fontSize: fontSize.meta,
            color: 'text.secondary',
            mt: 0.25,
          }}
        >
          {doc.locations.join(' · ')}
        </Typography>
      )}
      {/* A passage read by text recognition may differ from the scanned original. */}
      {doc.recognizedText && <RecognizedTextNotice />}
      {/* The Leerwert mark of a hit kept under an active filter. */}
      {doc.filterMatchLabel && (
        <Typography
          component="span"
          data-testid="source-filter-match"
          aria-label="Metadatenfilter: ohne Angabe im gefilterten Feld"
          sx={{
            display: 'block',
            fontSize: fontSize.label,
            color: 'text.secondary',
            mt: 0.25,
          }}
        >
          {doc.filterMatchLabel}
        </Typography>
      )}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'baseline',
          gap: 1,
          flexWrap: 'wrap',
          mt: 0.25,
        }}
      >
        {doc.freeze && (
          <Typography
            component="span"
            data-testid="source-frozen"
            sx={{ fontSize: fontSize.meta, color: 'warning.main', fontWeight: 600 }}
          >
            {freezeNotice(doc.freeze)}
          </Typography>
        )}
        {/* Every sourceType with a documentId opens via the content endpoint
          (LibraryDetailPage#handleOpenOriginal); a synthetic entry has none. */}
        {doc.attachment && (
          <Typography
            component="span"
            data-testid="source-attachment"
            sx={{ fontSize: fontSize.meta, color: 'text.secondary', fontWeight: 600 }}
          >
            Anhang
          </Typography>
        )}
        {doc.documentId && doc.attachment && (
          <Link
            component="button"
            type="button"
            underline="hover"
            disabled={downloading === doc.documentId}
            onClick={onDownload}
            sx={{ fontSize: fontSize.meta }}
          >
            Herunterladen
          </Link>
        )}
        {doc.documentId && !doc.attachment && (
          <Link
            component="button"
            type="button"
            underline="hover"
            onClick={onOpen}
            sx={{ fontSize: fontSize.meta }}
          >
            Dokument öffnen
          </Link>
        )}
        {/* a page at the source (Confluence) has no file of its own to download */}
        {/* an entry from before the source type was recorded may be such a page */}
        {doc.documentId && !doc.attachment && doc.sourceType && hasOwnOriginal(doc.sourceType) && (
          <Link
            component="button"
            type="button"
            underline="hover"
            disabled={downloading === doc.documentId}
            onClick={onDownload}
            sx={{ fontSize: fontSize.meta }}
          >
            Herunterladen
          </Link>
        )}
      </Box>
    </Box>
  )
}
