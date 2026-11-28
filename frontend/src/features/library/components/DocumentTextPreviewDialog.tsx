import { useCallback, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import GlobalStyles from '@mui/material/GlobalStyles'
import MarkdownRenderer from '@/shared/ui/markdown/MarkdownRenderer'
import ReadingModeDialog from '@/shared/ui/dialog/ReadingModeDialog'
import type { TextPreviewResult } from '../utils/documentContent'
import { fontFamily, fontSize } from '@/shared/theme/tokens'
import { NO_ANCHOR_NOTICE, passageRange } from '../utils/textPassage'
import { downloadBlob } from '../utils/documentContent'
import DownloadOriginalButton from './DownloadOriginalButton'
import ReadingLayout from './documentView/ReadingLayout'
import DocumentPaper from './documentView/DocumentPaper'
import { deskScrollSx } from './documentView/styles'
import PassageLabel from './documentView/PassageLabel'
import { anchorPlace, anchorQuote } from './documentView/findingText'
import { highlightStyles, markPassageBlocks, passageBlockSx } from './documentView/textMarks'
import { backLabel } from './documentView/backLabel'
import { OutlinePanel, OutlineToggle, OutlineToolbar } from './documentView/OutlinePanel'
import {
  useHeadingNavigation,
  useOutlineOpen,
  useRenderedHeadings,
} from './documentView/useHeadingNavigation'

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
const OUTLINE_ID = 'document-preview-outline'

/**
 * Client-side preview of Markdown/plain text originals. Security: no `rehype-raw`, so source HTML
 * stays inert; only allowed http(s) links are clickable, images never load; plain text is one
 * React text node. `preserveCitationMarkers` keeps `【source: …】` runs as written.
 */
export default function DocumentTextPreviewDialog({
  previewDocument,
  onClose,
}: DocumentTextPreviewDialogProps) {
  const [mark, setMark] = useState<{
    of: TextPreviewResult
    state: MarkState
    block: HTMLElement | null
  } | null>(null)
  const [paper, setPaper] = useState<HTMLDivElement | null>(null)
  const scroller = useRef<{ content: HTMLElement; range: Range } | null>(null)
  const [scrollBox, setScrollBox] = useState<HTMLDivElement | null>(null)

  // a Markdown original's outline: its headings, `#` to `######`, on the paper
  const { nodes: outline, headings } = useRenderedHeadings(
    previewDocument?.contentType === 'text/markdown' ? paper : null,
    'markdown',
    previewDocument,
  )
  const navigation = useHeadingNavigation(scrollBox, outline, headings)
  const { follow } = navigation
  const outlineState = useOutlineOpen(outline.length > 0)

  // The cited passage is marked with the CSS Custom Highlight API, which paints a Range without
  // touching the rendered DOM; the blocks it runs through get the edge stroke by attribute. A ref
  // callback, so it runs once the content is in the DOM and again for each newly previewed
  // document; later re-renders of the Markdown (link targets loading) replace text nodes, so a
  // mutation marks the passage anew - the view jumps to it only once.
  const markPassage = useCallback(
    (content: HTMLElement | null) => {
      const anchor = previewDocument?.anchor
      if (!content || !previewDocument || !anchor?.quoteStart) return
      const highlights = typeof CSS !== 'undefined' ? CSS.highlights : undefined
      let jumped = false
      const apply = () => {
        observer?.disconnect()
        const body = content.querySelector<HTMLElement>('[data-document-body]') ?? content
        const range = passageRange(body, anchor)
        let highlighted = false
        if (range && highlights && typeof Highlight !== 'undefined') {
          highlights.set(PASSAGE_HIGHLIGHT, new Highlight(range))
          highlighted = true
        } else {
          highlights?.delete(PASSAGE_HIGHLIGHT)
        }
        const block = range ? markPassageBlocks(body, range) : null
        scroller.current = range ? { content, range } : null
        if (range && !jumped) {
          jumped = true
          follow(scrollToPassage(content, range))
        }
        setMark({
          of: previewDocument,
          state: !range ? 'not-found' : highlighted ? 'marked' : 'scrolled',
          block,
        })
        observer?.observe(content, OBSERVED)
      }
      const observer =
        typeof MutationObserver !== 'undefined' ? new MutationObserver(apply) : undefined
      apply()
      return () => {
        observer?.disconnect()
        highlights?.delete(PASSAGE_HIGHLIGHT)
        scroller.current = null
      }
    },
    [previewDocument, follow],
  )

  const contentRef = useCallback(
    (content: HTMLDivElement | null) => {
      setScrollBox(content)
      const cleanup = markPassage(content)
      return () => {
        cleanup?.()
        setScrollBox(null)
      }
    },
    [markPassage],
  )

  const anchor = previewDocument?.anchor
  const current = mark?.of === previewDocument ? mark : null
  const markState = anchor === null ? 'no-anchor' : (current?.state ?? 'none')
  const status = {
    text:
      markState === 'not-found'
        ? 'Die Fundstelle wurde im Dokument nicht gefunden.'
        : markState === 'no-anchor'
          ? NO_ANCHOR_NOTICE
          : markState === 'marked'
            ? 'Fundstelle markiert.'
            : markState === 'scrolled'
              ? 'Zur Fundstelle gescrollt.'
              : '',
    warning: markState === 'not-found',
  }
  const canJump = markState === 'marked' || markState === 'scrolled'
  return (
    <ReadingModeDialog
      open={previewDocument != null}
      onClose={onClose}
      backLabel={backLabel(anchor)}
      titleId={TITLE_ID}
      title={previewDocument?.fileName}
      titleActions={
        previewDocument && (
          <DownloadOriginalButton
            onDownload={() => downloadBlob(previewDocument.blob, previewDocument.fileName)}
          />
        )
      }
    >
      <GlobalStyles styles={(theme) => highlightStyles(PASSAGE_HIGHLIGHT, theme)} />
      <ReadingLayout
        finding={
          anchor !== undefined ? { place: anchorPlace(anchor), quote: anchorQuote(anchor) } : null
        }
        status={status}
        onJump={
          canJump
            ? () => {
                if (scroller.current)
                  follow(scrollToPassage(scroller.current.content, scroller.current.range))
              }
            : undefined
        }
        panels={
          outlineState.open ? (
            <OutlinePanel
              id={OUTLINE_ID}
              nodes={outline}
              activeNode={navigation.active}
              onSelect={navigation.goTo}
            />
          ) : undefined
        }
      >
        {outlineState.toggleable && (
          <OutlineToolbar>
            <OutlineToggle
              open={outlineState.open}
              controls={OUTLINE_ID}
              onToggle={outlineState.toggle}
            />
          </OutlineToolbar>
        )}
        <Box
          ref={contentRef}
          data-testid="document-text-content"
          role="region"
          aria-label="Dokument"
          tabIndex={0}
          sx={deskScrollSx}
        >
          <DocumentPaper paperRef={setPaper} sx={passageBlockSx}>
            <PassageLabel block={current?.block ?? null} container={paper} />
            <Box data-document-body="">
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
            </Box>
          </DocumentPaper>
        </Box>
      </ReadingLayout>
    </ReadingModeDialog>
  )
}

const OBSERVED: MutationObserverInit = { childList: true, subtree: true, characterData: true }

/**
 * Scrolls the passage a third down the view by the range's own position (its element may be a
 * whole `<pre>`) and focuses the block that holds it, so a screen reader continues there.
 * Returns where the passage starts, for the outline.
 */
function scrollToPassage(content: HTMLElement, range: Range): Element {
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
  // an element boundary points at the child the passage starts with, not at the element itself
  const node = range.startContainer
  const start =
    node.nodeType === Node.ELEMENT_NODE ? (node.childNodes[range.startOffset] ?? node) : node
  return (start instanceof Element ? start : start.parentElement) ?? content
}

const BLOCKS = 'p, li, pre, td, th, blockquote, h1, h2, h3, h4, h5, h6'
