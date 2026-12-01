import { useCallback, useEffect, useMemo, useState } from 'react'
import Box from '@mui/material/Box'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import Link from '@mui/material/Link'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import CloseIcon from '@mui/icons-material/Close'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import SearchIcon from '@mui/icons-material/Search'
import visuallyHidden from '@mui/utils/visuallyHidden'
import type { CitationIndex } from '@/shared/ui/markdown/citations'
import { citationRowId, withTitleMetadataOnly } from '@/shared/ui/markdown/citations'
import type { SourceReference } from '@/shared/api/types'
import { useFeatureEnabled } from '@/shared/session/useFeatureEnabled'
import { downloadDocumentContent } from '@/features/library'
import type { OpenableDocument } from '@/features/library'
import { notify } from '@/shared/stores/notificationStore'
import { downloadChatAttachment } from '../api/chatAttachmentApi'
import { fontSize, iconSize } from '@/shared/theme/tokens'
import { formatDateTime } from '@/shared/utils/formatDate'
import { errorMessage } from '@/shared/utils/errorMessage'
import EvidenceDocRow from './EvidenceDocRow'
import { evidenceDocs, type EvidenceDoc } from './evidenceDocs'

interface SourceEvidenceDrawerProps {
  open: boolean
  onClose: () => void
  /** Scopes the rows' element ids to this answer - several answers each own a Belegfenster. */
  messageId: string
  citations: CitationIndex
  /** Rows in {@link CitationIndex.docs} a clicked footnote points at: they are marked, and the
   *  first one is scrolled into view on opening. Empty when opened via "Belege anzeigen". */
  focusedDocIndexes?: number[]
  /** When the answer arrived - the footer line. */
  answeredAt: Date
  /** MessageBubble's `useDocumentPreview()`; its dialogs render outside this Drawer so they
   *  survive it closing. */
  openDocument: (document: OpenableDocument) => Promise<void>
  /** Sub-queries of the search no confirmed Beleg covers - the foot only counts them, so their
   *  wording is listed here. */
  uncoveredSubQueries?: string[]
}

function formatAnsweredAt(answeredAt: Date): string {
  return formatDateTime(answeredAt)
}

/**
 * The Belegfenster: cited documents in citation order, then via "Nicht zitierte anzeigen" the
 * uncited ones in pipeline order, grouped under their own heading; search covers both. A row
 * names document and Fundort only.
 */
export default function SourceEvidenceDrawer({
  open,
  onClose,
  messageId,
  citations,
  focusedDocIndexes = [],
  answeredAt,
  openDocument,
  uncoveredSubQueries = [],
}: SourceEvidenceDrawerProps) {
  const [query, setQuery] = useState('')
  const [showUncited, setShowUncited] = useState(false)
  // Polite status line: the unfolded rows appear above the disclosure, out of a screen reader's
  // reading position, so their arrival is announced instead.
  const [announcement, setAnnouncement] = useState('')

  // Every opening starts with an empty search and uncited folded away, so a footnote's Beleg is
  // never hidden. State adjustment during render.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setQuery('')
      setShowUncited(false)
      setAnnouncement('')
    }
  }

  const firstFocusedDocIndex = focusedDocIndexes[0]
  useEffect(() => {
    if (!open || firstFocusedDocIndex === undefined) return
    // The Drawer mounts its rows in the same commit; one frame later they are laid out. Focus
    // follows the mark, so keyboard and screen reader users land on the Beleg they asked for.
    const frame = requestAnimationFrame(() => {
      const row = document.getElementById(citationRowId(messageId, firstFocusedDocIndex))
      row?.scrollIntoView?.({ block: 'center' })
      row?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [open, firstFocusedDocIndex, messageId])

  // Opens via the Bearer-authenticated content endpoint (ADR-0005); a CONFLUENCE document at its
  // own source URL instead (ADR-0023).
  async function handleOpenLocalOriginal(doc: EvidenceDoc) {
    if (!doc.documentId) return
    await openDocument({
      id: doc.documentId,
      fileName: doc.fileName,
      sourceType: doc.sourceType,
      sourceUrl: doc.sourceUrl,
      sourceEntryUrl: doc.sourceEntryUrl,
      anchor: doc.anchor,
      contentSha256: doc.contentSha256,
      chunkIndex: doc.chunkIndex,
    })
  }

  const [downloading, setDownloading] = useState<string | null>(null)
  async function handleDownloadOriginal(doc: EvidenceDoc) {
    if (!doc.documentId || downloading) return
    setDownloading(doc.documentId)
    try {
      if (doc.attachment) {
        await downloadChatAttachment({ id: doc.documentId, fileName: doc.fileName })
        return
      }
      await downloadDocumentContent(doc.documentId, doc.fileName)
    } catch (err) {
      notify(errorMessage(err, 'Das Original konnte nicht geladen werden.'), 'error')
    } finally {
      setDownloading(null)
    }
  }

  // Without metadata (ADR-0044) a Beleg carries no filter mark.
  const metadataEnabled = useFeatureEnabled('metadata')
  const shown = useCallback(
    (source: SourceReference | undefined) =>
      metadataEnabled ? source : withTitleMetadataOnly(source),
    [metadataEnabled],
  )

  const docs = useMemo(() => evidenceDocs(citations, shown), [citations, shown])

  const hasCited = citations.docs.length > 0
  const hasUncited = citations.uncited.length > 0
  const searching = query.trim().length > 0
  const visibleDocs = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return docs
      .filter((doc) => showUncited || doc.cited || needle.length > 0)
      .filter(
        (doc) =>
          needle.length === 0 ||
          doc.fileName.toLowerCase().includes(needle) ||
          doc.locations.some((location) => location.toLowerCase().includes(needle)),
      )
  }, [showUncited, docs, query])
  const visibleUncited = visibleDocs.filter((doc) => !doc.cited)
  const listId = `belege-${messageId}`

  const renderRow = (doc: EvidenceDoc) => (
    <EvidenceDocRow
      // Two distinct documents may share a file name and each get their own row,
      // so the file name alone is not a unique key.
      key={doc.documentId ?? doc.fileName}
      doc={doc}
      rowId={doc.docIndex !== undefined ? citationRowId(messageId, doc.docIndex) : undefined}
      focused={doc.docIndex !== undefined && focusedDocIndexes.includes(doc.docIndex)}
      downloading={downloading}
      onOpen={() => void handleOpenLocalOriginal(doc)}
      onDownload={() => void handleDownloadOriginal(doc)}
    />
  )

  function toggleUncited() {
    const next = !showUncited
    const count = citations.uncited.length
    setShowUncited(next)
    setAnnouncement(
      next
        ? count === 1
          ? '1 nicht zitierter Beleg eingeblendet'
          : `${count} nicht zitierte Belege eingeblendet`
        : 'Nicht zitierte Belege ausgeblendet',
    )
  }

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{
        paper: {
          role: 'dialog',
          'aria-label': 'Belege dieser Antwort',
          sx: { width: { xs: '100%', sm: 440 }, display: 'flex', flexDirection: 'column' },
        },
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: 1,
          px: 2.5,
          pt: 2,
          pb: 1.5,
          borderBottom: 1,
          borderColor: 'divider',
        }}
      >
        <Typography sx={{ flex: 1, minWidth: 0, fontSize: fontSize.title, fontWeight: 600 }}>
          Belege dieser Antwort
        </Typography>
        <IconButton size="small" onClick={onClose} aria-label="Belegfenster schließen">
          <CloseIcon sx={{ fontSize: iconSize.md }} />
        </IconButton>
      </Box>

      {uncoveredSubQueries.length > 0 && (
        <Box data-testid="uncovered-sub-queries" sx={{ px: 2.5, pt: 1.5, fontSize: fontSize.meta }}>
          <Typography
            id={`${messageId}-uncovered`}
            component="h3"
            sx={{ fontSize: fontSize.meta, fontWeight: 600 }}
          >
            Ohne Fundstelle
          </Typography>
          <Box
            component="ul"
            aria-labelledby={`${messageId}-uncovered`}
            sx={{ m: 0, mt: 0.5, pl: 2.5, color: 'text.secondary' }}
          >
            {uncoveredSubQueries.map((query, i) => (
              <li key={i}>{query}</li>
            ))}
          </Box>
        </Box>
      )}

      <Box sx={{ px: 2.5, py: 1.5 }}>
        <TextField
          fullWidth
          size="small"
          placeholder="In Belegen suchen …"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ fontSize: iconSize.sm }} />
                </InputAdornment>
              ),
            },
            htmlInput: { 'aria-label': 'In Belegen suchen' },
          }}
        />
      </Box>

      <Box id={listId} sx={{ flex: 1, overflowY: 'auto', px: 2.5, pb: 2 }}>
        {visibleDocs.length === 0 ? (
          <Typography sx={{ fontSize: fontSize.meta, color: 'text.secondary', py: 2 }}>
            {searching || hasCited
              ? 'Kein Beleg passt zur Suche.'
              : 'Diese Antwort zitiert keinen Beleg.'}
          </Typography>
        ) : (
          <>
            {visibleDocs.filter((doc) => doc.cited).map(renderRow)}
            {visibleUncited.length > 0 && (
              <Box role="group" aria-labelledby={`${messageId}-uncited`}>
                <Typography
                  id={`${messageId}-uncited`}
                  component="h3"
                  sx={{
                    fontSize: fontSize.meta,
                    fontWeight: 600,
                    // A cited group above needs the gap; alone, the heading starts the list.
                    mt: visibleUncited.length < visibleDocs.length ? 3 : 1.5,
                    mb: 0.5,
                  }}
                >
                  Nicht zitierte Belege
                </Typography>
                {visibleUncited.map(renderRow)}
              </Box>
            )}
          </>
        )}
        {/* Disclosure pattern: a fixed name, only aria-expanded (and the chevron) change. A search
          already covers the uncited rows, so the disclosure steps aside while one is active. */}
        {hasUncited && !searching && (
          <Link
            component="button"
            type="button"
            underline="hover"
            aria-expanded={showUncited}
            aria-controls={listId}
            onClick={toggleUncited}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.25,
              mt: 1.5,
              fontSize: fontSize.meta,
            }}
          >
            Nicht zitierte anzeigen
            <ExpandMoreIcon
              aria-hidden
              sx={{
                fontSize: iconSize.sm,
                transform: showUncited ? 'rotate(180deg)' : 'none',
                '@media (prefers-reduced-motion: no-preference)': {
                  transition: 'transform 120ms',
                },
              }}
            />
          </Link>
        )}
        <Box component="span" role="status" aria-live="polite" sx={visuallyHidden}>
          {announcement}
        </Box>
      </Box>

      <Box sx={{ px: 2.5, py: 1.5, borderTop: 1, borderColor: 'divider' }}>
        <Typography sx={{ fontSize: fontSize.label, color: 'text.secondary' }}>
          Stand der Antwort: {formatAnsweredAt(answeredAt)}
        </Typography>
      </Box>
    </Drawer>
  )
}
