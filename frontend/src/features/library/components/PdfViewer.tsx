import { useEffect, useEffectEvent, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs'
import type { PDFViewer as PdfJsViewer } from 'pdfjs-dist/legacy/web/pdf_viewer.mjs'
import 'pdfjs-dist/legacy/web/pdf_viewer.css'
import type { ChunkAnchor } from '@/shared/api/types'
import { isRecognizedText } from '@/shared/utils/recognizedText'
import { loadPdf, loadPdfViewer } from '../utils/pdfjs'
import { markedItems } from '../utils/quoteMatch'
import { sha256Hex } from '../utils/sha256'
import { drawRegions, framedPages, regionsOnPage } from '../utils/recognizedRegions'
import PdfOutline, { type OutlineNode } from './PdfOutline'
import { useUserScroll } from './documentView/readingPosition'
import RecognizedTextPanel from './RecognizedTextPanel'
import LoadingState from '@/shared/ui/states/LoadingState'
import useFullScreenDialog from '@/shared/ui/dialog/useFullScreenDialog'
import ReadingLayout from './documentView/ReadingLayout'
import PdfTools from './documentView/PdfTools'
import { FindingPanel } from './documentView/FindingCard'
import { anchorPlace, anchorQuote } from './documentView/findingText'
import { drawPassageMarks, labelFrame } from './documentView/passageMarks'
import {
  outlineTargets,
  passageOf,
  scanPassage,
  toOutline,
  type PdfJsOutlineItem,
} from './documentView/pdfDocumentOutline'
import {
  alignPage,
  contentRect,
  destinationX,
  readingAt,
  textSpans,
  type OutlineTarget,
  type Reading,
} from './documentView/pdfGeometry'
import { pagesSx } from './documentView/pdfPagesSx'
import {
  initialMarkState,
  scanStatusText,
  statusText,
  type MarkState,
} from './documentView/pdfStatus'

const ZOOM_STEP = 1.25
const MIN_SCALE = 0.25
const MAX_SCALE = 5
/** A PDF opens in page width, but no larger than this on a wide screen. */
const MAX_OPENING_SCALE = 1.6
/** On a phone, page width would shrink the text below reading size: it opens at least this large. */
const PHONE_MIN_SCALE = 0.7

const RECOGNIZED_TEXT_PANEL_ID = 'pdf-recognized-text'

export interface PdfViewerProps {
  data: ArrayBuffer
  anchor?: ChunkAnchor | null
  /** SHA-256 of the original as indexed when the citation was made; compared with `data`. */
  contentSha256?: string | null
  /** pdf.js could not open or render the file - the caller falls back to the browser viewer. */
  onError: (error: unknown) => void
  /** The cited document and passage; a scan's side panel shows the passage's recognized text. */
  documentId?: string | null
  chunkIndex?: number | null
}

/** A place the view went to itself, shown as current until the reader scrolls away. */
interface Pin extends Reading {
  /** For a passage: where it starts, to find its outline entry once the outline is known. */
  line?: number
}

/**
 * The PDF view behind „Dokument öffnen“: pdf.js's viewer with the outline, opened at the anchor
 * with the quoted passage marked; a missing quote or changed checksum is stated. No annotations,
 * forms or scripting. A scan gets the anchor's frames drawn, plus „Erkannter Text“ beside it.
 */
export default function PdfViewer({
  data,
  anchor,
  contentSha256,
  onError,
  documentId,
  chunkIndex,
}: PdfViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const viewerRef = useRef<PdfJsViewer | null>(null)
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [outline, setOutline] = useState<OutlineNode[]>([])
  const targetsRef = useRef<OutlineTarget[]>([])
  const [outlineOpen, setOutlineOpen] = useState(true)
  const [reading, setReading] = useState<Reading>({ page: 1, node: null })
  // the entry just chosen, or the passage just opened, stays the current place until the reader
  // scrolls on their own
  const [pinned, setPinned] = useState<Pin | null>(null)
  const scrolledByView = useUserScroll(containerRef, () => setPinned(null))
  // the passage's place: its page, and the outline entry above it once the outline is known
  function pinAt(
    container: HTMLElement,
    viewer: PdfJsViewer,
    pageNumber: number,
    mark: HTMLElement,
  ) {
    scrolledByView()
    const line = contentRect(mark, container).top
    const { node } = readingAt(container, viewer, targetsRef.current, line)
    setPinned({ page: pageNumber, node, line })
  }
  const pinPassage = useEffectEvent(pinAt)
  const [scale, setScale] = useState(1)
  // the page the passage starts on; the status names it, not the page scrolled to since
  const [markedPage, setMarkedPage] = useState(1)
  const firstMarkRef = useRef<HTMLElement | null>(null)
  const phone = useFullScreenDialog()
  const phoneRef = useRef(phone)
  useEffect(() => {
    phoneRef.current = phone
  }, [phone])
  const recognized = isRecognizedText(anchor)
  const [recognizedOpen, setRecognizedOpen] = useState(true)
  const [markState, setMarkState] = useState<MarkState>(() => initialMarkState(anchor))
  const [changed, setChanged] = useState(false)
  const reportError = useEffectEvent((error: unknown) => onError(error))

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    let cancelled = false
    let task: PDFDocumentLoadingTask | null = null
    const abort = new AbortController()
    let teardown = () => {}

    void (async () => {
      try {
        const [loading, { pdfjs, viewer: pdfjsViewer }] = await Promise.all([
          loadPdf(data),
          loadPdfViewer(),
        ])
        task = loading
        if (cancelled) {
          void loading.destroy()
          return
        }
        const document = await loading.promise
        if (cancelled) return

        const eventBus = new pdfjsViewer.EventBus()
        const linkService = new pdfjsViewer.PDFLinkService({ eventBus })
        // abortSignal is honoured by PDFViewer but missing from its typings.
        const viewer = new pdfjsViewer.PDFViewer({
          container,
          eventBus,
          linkService,
          annotationMode: pdfjs.AnnotationMode.DISABLE,
          textLayerMode: 1,
          abortSignal: abort.signal,
        } as ConstructorParameters<typeof pdfjsViewer.PDFViewer>[0])
        linkService.setViewer(viewer)
        viewerRef.current = viewer
        // Detaching cancels the text layers pdf.js keeps in a static registry; otherwise each closed
        // viewer would stay in memory.
        teardown = () => {
          viewer.setDocument(null)
          linkService.setDocument(null)
        }

        const scan = isRecognizedText(anchor)
        let frames = scan ? framedPages(anchor) : null
        // Frames beyond the last page belong to another file: open the page only.
        if (frames && frames.from > document.numPages) {
          frames = null
          setMarkState('page-only')
        }
        const firstFramed = frames?.from
        const passage = scan
          ? scanPassage(document, anchor, frames)
          : await passageOf(document, anchor)
        if (cancelled) return
        if (!scan && anchor?.quoteStart && passage === null) setMarkState('not-found')
        let jumped = false

        eventBus.on('pagesinit', () => {
          viewer.currentScaleValue = 'page-width'
          const fitted = viewer.currentScale
          if (phoneRef.current && fitted < PHONE_MIN_SCALE) viewer.currentScale = PHONE_MIN_SCALE
          else if (fitted > MAX_OPENING_SCALE) viewer.currentScale = MAX_OPENING_SCALE
          if (passage) {
            viewer.scrollPageIntoView({ pageNumber: passage.from })
            alignPage(container, viewer, passage.from)
          }
        })
        if (frames) {
          eventBus.on(
            'pagerendered',
            ({ pageNumber, source }: { pageNumber: number; source: { div: HTMLElement } }) => {
              const first = drawRegions(source.div, regionsOnPage(anchor, pageNumber))
              if (first && pageNumber === firstFramed) {
                labelFrame(first)
                firstMarkRef.current = first
              }
              // drawn again after every zoom step, scrolled to only once
              if (first && pageNumber === firstFramed && !jumped) {
                jumped = true
                first.scrollIntoView?.({ block: 'center' })
                alignPage(container, viewer, pageNumber, first)
                pinPassage(container, viewer, pageNumber, first)
                setMarkState('framed')
              }
            },
          )
        }
        // pdf.js's own current page is the most visible one, which with pages of different widths
        // is often not the one at the top: page and outline entry are measured at the reading line
        eventBus.on('updateviewarea', () => {
          const next = readingAt(container, viewer, targetsRef.current)
          setReading((previous) =>
            previous.page === next.page && previous.node === next.node ? previous : next,
          )
        })
        eventBus.on('scalechanging', ({ scale: next }: { scale: number }) => setScale(next))
        eventBus.on(
          'textlayerrendered',
          ({ pageNumber, source }: { pageNumber: number; source: { div: HTMLElement } }) => {
            if (scan || !passage || !anchor?.quoteStart) return
            if (pageNumber < passage.from || pageNumber > passage.to) return
            const startsHere = pageNumber === passage.from
            const spans = textSpans(source.div)
            const range = markedItems(
              spans.map((span) => span.textContent ?? ''),
              anchor.quoteStart,
              anchor.quoteEnd,
              { startsHere, endsHere: pageNumber === passage.to },
            )
            if (range) {
              for (let i = range[0]; i <= range[1]; i++) spans[i].classList.add('passage')
              const band = drawPassageMarks(source.div, spans.slice(range[0], range[1] + 1), {
                label: startsHere,
              })
              if (startsHere) firstMarkRef.current = band ?? spans[range[0]]
              // a text layer renders again on zoom and when its page scrolls back into view - the
              // passage stays marked, but the view jumps to it only once
              if (startsHere && !jumped) {
                jumped = true
                spans[range[0]].scrollIntoView?.({ block: 'center', inline: 'nearest' })
                alignPage(container, viewer, pageNumber, spans[range[0]])
                pinPassage(container, viewer, pageNumber, spans[range[0]])
                setMarkedPage(pageNumber)
                setMarkState('marked')
              }
            } else if (startsHere && !jumped) {
              jumped = true
              setMarkState('not-found')
            }
          },
        )

        viewer.setDocument(document)
        linkService.setDocument(document)
        setPdf(document)
        const items = (await document.getOutline()) as PdfJsOutlineItem[] | null
        const nodes = await toOutline(document, items ?? [])
        if (cancelled) return
        const targets = outlineTargets(nodes)
        targetsRef.current = targets
        setOutline(nodes)
        setReading(readingAt(container, viewer, targets))
        setPinned((pin) =>
          pin?.line === undefined
            ? pin
            : { ...pin, node: readingAt(container, viewer, targets, pin.line).node },
        )
      } catch (error) {
        if (!cancelled) reportError(error)
      }
    })()

    return () => {
      cancelled = true
      viewerRef.current = null
      targetsRef.current = []
      teardown()
      abort.abort()
      void task?.destroy()
    }
  }, [data, anchor])

  useEffect(() => {
    if (!contentSha256 || !anchor) return
    let cancelled = false
    // No crypto.subtle without a secure context (plain-HTTP intranet): skip, reading "unchanged".
    if (!globalThis.crypto?.subtle) return
    sha256Hex(data).then(
      (actual) => {
        if (!cancelled) setChanged(actual !== contentSha256.toLowerCase())
      },
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [data, contentSha256, anchor])

  function zoom(factor: number) {
    const viewer = viewerRef.current
    if (!viewer) return
    viewer.currentScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, viewer.currentScale * factor))
    // pdf.js keeps the place in view while zooming: the current place stays
    scrolledByView()
  }

  function fitWidth() {
    if (!viewerRef.current) return
    viewerRef.current.currentScaleValue = 'page-width'
    scrolledByView()
  }

  function goTo(node: OutlineNode) {
    const viewer = viewerRef.current
    const container = containerRef.current
    const target = targetsRef.current.find((candidate) => candidate.node === node)
    if (!viewer || !container || !target) return
    viewer.scrollPageIntoView({ pageNumber: target.pageNumber, destArray: target.destArray })
    alignPage(container, viewer, target.pageNumber, destinationX(viewer, target))
    scrolledByView()
    setPinned({ page: target.pageNumber, node: target.node })
  }

  function goToPage(next: number) {
    const viewer = viewerRef.current
    const container = containerRef.current
    if (!viewer || !container) return
    setPinned(null)
    viewer.currentPageNumber = next
    alignPage(container, viewer, next)
  }

  function jumpToPassage() {
    const mark = firstMarkRef.current
    const viewer = viewerRef.current
    const container = containerRef.current
    if (!mark || !viewer || !container) return
    mark.scrollIntoView?.({ block: 'center', inline: 'nearest' })
    const pageNumber = Number(mark.closest<HTMLElement>('.page')?.dataset.pageNumber) || markedPage
    alignPage(container, viewer, pageNumber, mark)
    pinAt(container, viewer, pageNumber, mark)
  }

  const page = pinned?.page ?? reading.page
  const currentNode = pinned ? pinned.node : reading.node

  const numPages = pdf?.numPages ?? 0
  const hasOutline = outline.length > 0
  const status = {
    text: recognized
      ? scanStatusText(markState, changed, anchor)
      : statusText(markState, changed, anchor?.pageFrom != null, markedPage),
    warning: changed || markState === 'not-found',
  }
  const canJump = markState === 'marked' || markState === 'framed'
  const showOutline = hasOutline && outlineOpen
  const showRecognized = recognized && recognizedOpen && anchor != null
  return (
    <ReadingLayout
      finding={
        anchor !== undefined
          ? { place: anchorPlace(anchor), quote: recognized ? '' : anchorQuote(anchor) }
          : null
      }
      status={status}
      onJump={canJump ? jumpToPassage : undefined}
      panels={
        showOutline || showRecognized ? (
          <>
            {showOutline && (
              <FindingPanel>
                <Box
                  id="pdf-outline"
                  component="nav"
                  aria-label="Inhaltsverzeichnis"
                  sx={{ mx: -1 }}
                >
                  <PdfOutline nodes={outline} activeNode={currentNode} onSelect={goTo} />
                </Box>
              </FindingPanel>
            )}
            {showRecognized && (
              <FindingPanel>
                <RecognizedTextPanel
                  id={RECOGNIZED_TEXT_PANEL_ID}
                  anchor={anchor}
                  documentId={documentId}
                  chunkIndex={chunkIndex}
                />
              </FindingPanel>
            )}
          </>
        ) : undefined
      }
    >
      <Box sx={{ position: 'relative', flex: 1, minWidth: 0, minHeight: 160 }}>
        {!pdf && (
          <Box sx={{ position: 'absolute', inset: 0, p: 2 }}>
            <LoadingState shape="block" />
          </Box>
        )}
        <Box
          ref={containerRef}
          data-testid="pdf-container"
          tabIndex={0}
          role="region"
          aria-label="Seiten"
          sx={pagesSx}
        >
          <div className="pdfViewer" />
        </Box>
        <PdfTools
          page={page}
          numPages={numPages}
          scale={scale}
          onPage={goToPage}
          onZoomIn={() => zoom(ZOOM_STEP)}
          onZoomOut={() => zoom(1 / ZOOM_STEP)}
          onFitWidth={fitWidth}
          hasOutline={hasOutline}
          outlineOpen={outlineOpen}
          outlineId="pdf-outline"
          onToggleOutline={() => setOutlineOpen((open) => !open)}
          recognized={recognized}
          recognizedOpen={recognizedOpen}
          recognizedId={RECOGNIZED_TEXT_PANEL_ID}
          onToggleRecognized={() => setRecognizedOpen((open) => !open)}
        />
      </Box>
    </ReadingLayout>
  )
}
