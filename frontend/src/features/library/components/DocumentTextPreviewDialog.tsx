import { useCallback, useState } from 'react'
import Box from '@mui/material/Box'
import GlobalStyles from '@mui/material/GlobalStyles'
import Typography from '@mui/material/Typography'
import visuallyHidden from '@mui/utils/visuallyHidden'
import MarkdownRenderer from '@/shared/ui/markdown/MarkdownRenderer'
import type { TextPreviewResult } from '../utils/documentContent'
import { fontFamily, fontSize, markHighlight } from '@/shared/theme/tokens'
import { NO_ANCHOR_NOTICE, passageRange } from '../utils/textPassage'
import { downloadBlob } from '../utils/documentContent'
import DownloadOriginalButton from './DownloadOriginalButton'
import ViewDialog from '@/shared/ui/dialog/ViewDialog'

/** Name of the CSS Custom Highlight that marks the cited passage. */
const PASSAGE_HIGHLIGHT = 'opaa-passage'

type MarkState = 'none' | 'marked' | 'scrolled' | 'not-found' | 'no-anchor'

interface DocumentTextPreviewDialogProps {
  /** `null` closes the dialog and keeps the content out of the DOM; not `document`, the global. */
  previewDocument: TextPreviewResult | null
  onClose: () => void
}

// MUI's Dialog does not wire `aria-labelledby` to its DialogTitle; the id pair names the dialog.
const TITLE_ID = 'document-preview-title'

/**
 * Client-side preview of Markdown/plain text originals. Security: no `rehype-raw`, so source HTML
 * stays inert; only allowed http(s) links are clickable, images never load; plain text is one
 * React text node. `preserveCitationMarkers` keeps `【source: …】` runs as written.
 */
export default function DocumentTextPreviewDialog({
  previewDocument,
  onClose,
}: DocumentTextPreviewDialogProps) {
  const [mark, setMark] = useState<{ of: TextPreviewResult; state: MarkState } | null>(null)

  // Marks the cited passage with the CSS Custom Highlight API, without touching the DOM. The ref
  // callback runs per previewed document; re-renders replacing text nodes mark it anew via a
  // mutation, while the view jumps to it only once.
  const markPassage = useCallback(
    (content: HTMLElement | null) => {
      const anchor = previewDocument?.anchor
      if (!content || !previewDocument || !anchor?.quoteStart) return
      const highlights = typeof CSS !== 'undefined' ? CSS.highlights : undefined
      let jumped = false
      const apply = () => {
        const range = passageRange(content, anchor)
        let highlighted = false
        if (range && highlights && typeof Highlight !== 'undefined') {
          highlights.set(PASSAGE_HIGHLIGHT, new Highlight(range))
          highlighted = true
        } else {
          highlights?.delete(PASSAGE_HIGHLIGHT)
        }
        if (range && !jumped) {
          jumped = true
          scrollToPassage(content, range)
        }
        setMark({
          of: previewDocument,
          state: !range ? 'not-found' : highlighted ? 'marked' : 'scrolled',
        })
      }
      apply()
      const observer =
        typeof MutationObserver !== 'undefined' ? new MutationObserver(apply) : undefined
      observer?.observe(content, { childList: true, subtree: true, characterData: true })
      return () => {
        observer?.disconnect()
        highlights?.delete(PASSAGE_HIGHLIGHT)
      }
    },
    [previewDocument],
  )

  const markState =
    previewDocument?.anchor === null
      ? 'no-anchor'
      : mark?.of === previewDocument
        ? mark.state
        : 'none'
  const status = (
    <Typography
      role="status"
      sx={
        markState === 'not-found'
          ? { px: 3, pb: 1, fontSize: fontSize.text, color: 'warning.main', fontWeight: 600 }
          : markState === 'no-anchor'
            ? { px: 3, pb: 1, fontSize: fontSize.text, color: 'text.secondary' }
            : visuallyHidden
      }
    >
      {markState === 'not-found'
        ? 'Die Fundstelle wurde im Dokument nicht gefunden.'
        : markState === 'no-anchor'
          ? NO_ANCHOR_NOTICE
          : markState === 'marked'
            ? 'Fundstelle markiert.'
            : markState === 'scrolled'
              ? 'Zur Fundstelle gescrollt.'
              : ''}
    </Typography>
  )
  return (
    <ViewDialog
      open={previewDocument != null}
      onClose={onClose}
      width="editor"
      titleId={TITLE_ID}
      title={previewDocument?.fileName}
      titleActions={
        previewDocument && (
          <DownloadOriginalButton
            onDownload={() => downloadBlob(previewDocument.blob, previewDocument.fileName)}
          />
        )
      }
      contentRef={markPassage}
      toolbar={status}
    >
      <GlobalStyles
        styles={{
          [`::highlight(${PASSAGE_HIGHLIGHT})`]: { backgroundColor: markHighlight },
          '@media (forced-colors: active)': {
            [`::highlight(${PASSAGE_HIGHLIGHT})`]: { backgroundColor: 'Mark', color: 'MarkText' },
          },
        }}
      />
      {previewDocument?.contentType === 'text/markdown' ? (
        <MarkdownRenderer content={previewDocument.content} preserveCitationMarkers />
      ) : (
        <Box
          component="pre"
          sx={{
            m: 0,
            fontFamily: fontFamily.mono,
            fontSize: fontSize.text,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {previewDocument?.content}
        </Box>
      )}
    </ViewDialog>
  )
}

/**
 * Scrolls the passage to the middle of the view by the range's own position (its element may be a
 * whole `<pre>`) and focuses the block that holds it, so a screen reader continues there.
 */
function scrollToPassage(content: HTMLElement, range: Range) {
  const rect = range.getBoundingClientRect?.()
  if (rect) {
    const top = content.getBoundingClientRect().top
    content.scrollTop += rect.top - top - content.clientHeight / 3
  }
  const block = range.startContainer.parentElement?.closest<HTMLElement>(BLOCKS)
  if (block && content.contains(block)) {
    if (!block.hasAttribute('tabindex')) block.setAttribute('tabindex', '-1')
    block.focus({ preventScroll: true })
  }
}

const BLOCKS = 'p, li, pre, td, th, blockquote, h1, h2, h3, h4, h5, h6'
