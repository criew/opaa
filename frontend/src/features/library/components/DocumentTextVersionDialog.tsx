import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import type {
  DocumentTextPassage,
  DocumentTextResponse,
  DocumentTextSection,
} from '@/shared/api/types'
import { notify } from '@/shared/stores/notificationStore'
import { fontSize } from '@/shared/theme/tokens'
import { getDocumentText } from '../api/libraryApi'
import { downloadDocumentContent } from '../utils/documentContent'
import type { TextVersionPreview } from '../utils/documentContent'
import DownloadOriginalButton from './DownloadOriginalButton'
import ReadingModeDialog from '@/shared/ui/dialog/ReadingModeDialog'
import useFullScreenDialog from '@/shared/ui/dialog/useFullScreenDialog'
import ReadingLayout from './documentView/ReadingLayout'
import DocumentPaper from './documentView/DocumentPaper'
import { deskScrollSx } from './documentView/styles'
import { levelTree, flattenTree } from './documentView/headingOutline'
import { OutlinePanel, OutlineToggle } from './documentView/OutlinePanel'
import { useOutlineOpen } from './documentView/useHeadingNavigation'
import { passageLabelSx } from './documentView/styles'
import { anchorPlace, anchorQuote } from './documentView/findingText'
import { passageBandSx } from './documentView/textMarks'
import { backLabel } from './documentView/backLabel'
import PassageTableView from './documentView/PassageTableView'
import { passageTable } from '../utils/passageTable'
import { lastAtOrBefore, readingLine, useUserScroll } from './documentView/readingPosition'
import LoadError from '@/shared/ui/states/LoadError'
import LoadingState from '@/shared/ui/states/LoadingState'
import EmptyState from '@/shared/ui/states/EmptyState'
import { errorMessage } from '@/shared/utils/errorMessage'

/** Passages per request - the server's own upper bound. */
const WINDOW = 40
/** Passages loaded ahead of the cited one, so it does not open at the very top. */
const LEAD = 5

const TITLE_ID = 'document-text-version-title'
const OUTLINE_ID = 'document-text-version-outline'

interface Loaded {
  of: TextVersionPreview
  first: number | null
  last: number | null
  passages: DocumentTextPassage[]
  sections: DocumentTextSection[]
  sectionsTruncated: boolean
}

type MarkState = 'none' | 'marked' | 'changed' | 'not-found'

interface DocumentTextVersionDialogProps {
  /** `null` keeps the dialog closed. */
  preview: TextVersionPreview | null
  onClose: () => void
}

/**
 * „Dokument öffnen“ for a format without a view of its own (presentations, workbooks, older Office
 * formats): the indexed text in reading order, opened at the cited chunk and marked as a whole,
 * loaded in windows with an outline to reach any section. The original stays one click away.
 */
export default function DocumentTextVersionDialog({
  preview,
  onClose,
}: DocumentTextVersionDialogProps) {
  const phone = useFullScreenDialog()
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [failure, setFailure] = useState<{ of: TextVersionPreview; message: string } | null>(null)
  const [loadingMore, setLoadingMore] = useState<'before' | 'after' | 'jump' | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  // What the next render restores: a passage to show, or the distance from the bottom after text
  // was prepended.
  const pendingScroll = useRef<{ chunkIndex: number; focus: boolean } | null>(null)
  const keepFromBottom = useRef<number | null>(null)
  // Raised by a retry after a failed load; the effect below asks again for the same preview.
  const [attempt, setAttempt] = useState(0)
  // The outline marks the section just chosen in it; once the reader scrolls on their own, the
  // section at the reading line; before either, the cited passage's section.
  const [chosen, setChosen] = useState<{
    of: TextVersionPreview
    section: DocumentTextSection
  } | null>(null)
  const [readAt, setReadAt] = useState<{ of: TextVersionPreview; chunkIndex: number } | null>(null)
  // the preview whose outline follows the reading line, once its reader scrolled on their own
  const [following, setFollowing] = useState<TextVersionPreview | null>(null)
  // the scrolling element mounts anew with new text and when the layout switches to the phone's
  const scrollerKey = useMemo(() => ({ loaded, phone }), [loaded, phone])
  const scrolledByView = useUserScroll(
    scrollRef,
    () => {
      setFollowing(preview)
      setChosen(null)
      trackReading(true)
    },
    scrollerKey,
  )

  useEffect(() => {
    if (!preview) return
    let cancelled = false
    const target = preview.chunkIndex
    const from = target != null ? Math.max(0, target - LEAD) : undefined
    const load = async (): Promise<DocumentTextResponse> => {
      const text = await getDocumentText(preview.documentId, {
        from,
        to: from != null ? from + WINDOW - 1 : undefined,
        sections: true,
      })
      // A passage beyond the current index (re-indexed since the citation) opens at the beginning.
      if (text.passages.length === 0 && from != null && text.firstChunkIndex != null) {
        const start = await getDocumentText(preview.documentId, {})
        return { ...start, sections: text.sections, sectionsTruncated: text.sectionsTruncated }
      }
      return text
    }
    load()
      .then((text) => {
        if (cancelled) return
        pendingScroll.current = target != null ? { chunkIndex: target, focus: true } : null
        setLoaded({
          of: preview,
          first: text.firstChunkIndex ?? null,
          last: text.lastChunkIndex ?? null,
          passages: text.passages,
          sections: text.sections,
          sectionsTruncated: text.sectionsTruncated,
        })
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setFailure({
          of: preview,
          message: errorMessage(err, 'Die Textfassung konnte nicht geladen werden.'),
        })
      })
    return () => {
      cancelled = true
    }
  }, [preview, attempt])

  const current = loaded?.of === preview ? loaded : null
  const failed = failure?.of === preview ? failure.message : null

  useLayoutEffect(() => {
    const container = scrollRef.current
    if (!container || !current) return
    if (keepFromBottom.current != null) {
      container.scrollTop = container.scrollHeight - keepFromBottom.current
      keepFromBottom.current = null
      scrolledByView()
    }
    const pending = pendingScroll.current
    if (pending) {
      pendingScroll.current = null
      const block = container.querySelector<HTMLElement>(
        `[data-chunk-index="${pending.chunkIndex}"]`,
      )
      if (block && pending.focus) {
        block.scrollIntoView?.({ block: 'center' })
        block.focus({ preventScroll: true })
      } else if (block) {
        showSection(block)
      }
      scrolledByView()
    }
  }, [current, scrolledByView])

  async function loadWindow(
    range: { from: number; to: number },
    place: 'before' | 'after' | 'jump',
    scrollTo?: number,
  ) {
    if (!preview || !current) return
    setLoadingMore(place)
    try {
      const text = await getDocumentText(preview.documentId, range)
      const container = scrollRef.current
      if (place === 'before' && container) {
        keepFromBottom.current = container.scrollHeight - container.scrollTop
      }
      if (scrollTo != null) pendingScroll.current = { chunkIndex: scrollTo, focus: false }
      setLoaded((previous) => {
        if (!previous || previous.of !== preview) return previous
        const passages =
          place === 'jump'
            ? text.passages
            : place === 'before'
              ? [...text.passages, ...previous.passages]
              : [...previous.passages, ...text.passages]
        // An empty answer means nothing further lies in that direction.
        const empty = text.passages.length === 0
        return {
          ...previous,
          passages,
          first: place === 'before' && empty ? previous.passages[0].chunkIndex : previous.first,
          last: place === 'after' && empty ? previous.passages.at(-1)!.chunkIndex : previous.last,
        }
      })
    } catch (err) {
      notify(errorMessage(err, 'Die Textfassung konnte nicht geladen werden.'), 'error')
    } finally {
      setLoadingMore(null)
    }
  }

  function choose(section: DocumentTextSection) {
    if (!preview) return
    setFollowing(null)
    setChosen({ of: preview, section })
    goTo(section.chunkIndex)
  }

  function trackReading(always = false) {
    const container = scrollRef.current
    if (!container || !preview || (!always && following !== preview)) return
    const chunkIndex = chunkAtReadingLine(container)
    if (chunkIndex === null) return
    setReadAt((previous) =>
      previous?.of === preview && previous.chunkIndex === chunkIndex
        ? previous
        : { of: preview, chunkIndex },
    )
  }

  function goTo(chunkIndex: number) {
    const container = scrollRef.current
    const block = container?.querySelector<HTMLElement>(`[data-chunk-index="${chunkIndex}"]`)
    if (block) {
      showSection(block)
      scrolledByView()
      return
    }
    void loadWindow({ from: chunkIndex, to: chunkIndex + WINDOW - 1 }, 'jump', chunkIndex)
  }

  const passages = current?.passages ?? []
  const firstLoaded = passages[0]?.chunkIndex
  const lastLoaded = passages.at(-1)?.chunkIndex
  const hasBefore = current?.first != null && firstLoaded != null && firstLoaded > current.first
  const hasAfter = current?.last != null && lastLoaded != null && lastLoaded < current.last
  const target = preview?.chunkIndex ?? null
  const markState = current ? passageMarkState(preview, current) : 'none'
  const sections = current?.sections ?? []
  const sectionsAt = new Map<number, DocumentTextSection[]>()
  for (const section of sections) {
    sectionsAt.set(section.chunkIndex, [...(sectionsAt.get(section.chunkIndex) ?? []), section])
  }
  const readChunk = readAt?.of === preview ? readAt.chunkIndex : null
  const activeSection =
    chosen?.of === preview
      ? chosen.section
      : readChunk != null
        ? lastSectionAtOrBefore(sections, readChunk)
        : target != null
          ? lastSectionAtOrBefore(sections, target)
          : null
  // the outline as a tree by level, as beside the other views
  const loadedSections = current?.sections
  const sectionNodes = useMemo(
    () =>
      levelTree(
        loadedSections ?? [],
        (section) => section.level,
        (section) => section.label,
      ),
    [loadedSections],
  )
  const nodeOfSection = new Map(flattenTree(sectionNodes).map((node) => [node.value, node]))
  const {
    open: outlineOpen,
    toggleable,
    toggle: toggleOutline,
  } = useOutlineOpen(sections.length > 0)

  const anchor = preview?.anchor
  const status = {
    text: statusText(markState),
    warning: markState === 'changed' || markState === 'not-found',
  }
  const cited = target != null || anchor !== undefined
  const outline = outlineOpen && current && (
    <OutlinePanel
      id={OUTLINE_ID}
      nodes={sectionNodes}
      activeNode={activeSection ? (nodeOfSection.get(activeSection) ?? null) : null}
      onSelect={(node) => choose(node.value)}
    >
      {current.sectionsTruncated && (
        <Typography sx={{ fontSize: fontSize.meta, color: 'text.secondary', mt: 1, px: 1 }}>
          Die Gliederung ist gekürzt.
        </Typography>
      )}
    </OutlinePanel>
  )

  function jumpToPassage() {
    if (target == null) return
    setFollowing(null)
    setChosen(null)
    setReadAt(null)
    const block = scrollRef.current?.querySelector<HTMLElement>(`[data-chunk-index="${target}"]`)
    if (!block) {
      goTo(target)
      return
    }
    block.scrollIntoView?.({ block: 'center' })
    block.focus({ preventScroll: true })
    scrolledByView()
  }

  return (
    <ReadingModeDialog
      open={preview != null}
      onClose={onClose}
      backLabel={backLabel(anchor)}
      titleId={TITLE_ID}
      title={preview?.fileName}
      titleActions={
        preview && (
          <DownloadOriginalButton
            onDownload={async () => {
              await downloadDocumentContent(preview.documentId, preview.fileName)
            }}
          />
        )
      }
    >
      <ReadingLayout
        finding={cited ? { place: anchorPlace(anchor), quote: anchorQuote(anchor) } : null}
        status={status}
        onJump={markState === 'marked' || markState === 'changed' ? jumpToPassage : undefined}
        panels={outline || undefined}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            px: { xs: 2, sm: 3 },
            pb: 1,
            flex: 'none',
          }}
        >
          {toggleable && (
            <OutlineToggle open={outlineOpen} controls={OUTLINE_ID} onToggle={toggleOutline} />
          )}
          <Typography sx={{ fontSize: fontSize.text, color: 'text.secondary' }}>
            Textfassung – das Layout des Originals wird nicht wiedergegeben.
          </Typography>
        </Box>
        {failed ? (
          <Box sx={{ m: 2, alignSelf: 'flex-start' }}>
            <LoadError
              message="Die Textfassung konnte nicht geladen werden."
              detail={failed}
              onRetry={() => {
                setFailure(null)
                setAttempt((n) => n + 1)
              }}
            />
          </Box>
        ) : !current ? (
          <Box sx={{ m: 3, flex: 1 }}>
            <LoadingState shape="lines" count={8} />
          </Box>
        ) : passages.length === 0 ? (
          <Box sx={{ m: 3 }}>
            <EmptyState message="Für dieses Dokument liegt keine Textfassung vor. Das Original lässt sich oben herunterladen." />
          </Box>
        ) : (
          <Box
            ref={scrollRef}
            data-testid="text-version-content"
            role="region"
            aria-label="Dokument"
            tabIndex={0}
            sx={deskScrollSx}
            onScroll={() => trackReading()}
          >
            <DocumentPaper>
              {hasBefore && (
                <Button
                  size="small"
                  disabled={loadingMore === 'after'}
                  loading={loadingMore === 'before'}
                  onClick={() =>
                    void loadWindow(
                      {
                        from: Math.max(current.first ?? 0, firstLoaded! - WINDOW),
                        to: firstLoaded! - 1,
                      },
                      'before',
                    )
                  }
                  sx={{ mb: 2 }}
                >
                  Vorherigen Text laden
                </Button>
              )}
              {passages.map((passage) => (
                <Box key={passage.chunkIndex}>
                  {sectionsAt.get(passage.chunkIndex)?.map((section, index) => (
                    <Typography
                      key={index}
                      component={headingTag(section.level)}
                      sx={{
                        fontSize: section.level === 1 ? fontSize.title : fontSize.text,
                        fontWeight: 600,
                        mt: 2,
                        mb: 1,
                      }}
                    >
                      {section.label}
                    </Typography>
                  ))}
                  {passage.chunkIndex === target && (
                    <Box
                      component="span"
                      aria-hidden="true"
                      data-testid="passage-label"
                      sx={[
                        passageLabelSx,
                        { position: 'static', display: 'inline-block', mb: 0.5 },
                      ]}
                    >
                      Fundstelle
                    </Box>
                  )}
                  <Box
                    data-chunk-index={passage.chunkIndex}
                    tabIndex={-1}
                    role={passage.chunkIndex === target ? 'region' : undefined}
                    aria-label={passage.chunkIndex === target ? 'Fundstelle' : undefined}
                    sx={[
                      {
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                        fontSize: fontSize.title,
                        lineHeight: 1.6,
                        mb: 1.5,
                      },
                      passage.chunkIndex === target && {
                        ...passageBandSx,
                        pl: 2,
                        pr: 1,
                        py: 0.5,
                        borderRadius: 1,
                      },
                    ]}
                  >
                    <PassageContent passage={passage} />
                  </Box>
                </Box>
              ))}
              {hasAfter && (
                <Button
                  size="small"
                  disabled={loadingMore === 'before'}
                  loading={loadingMore === 'after'}
                  onClick={() =>
                    void loadWindow({ from: lastLoaded! + 1, to: lastLoaded! + WINDOW }, 'after')
                  }
                >
                  Weiteren Text laden
                </Button>
              )}
            </DocumentPaper>
          </Box>
        )}
      </ReadingLayout>
    </ReadingModeDialog>
  )
}

/**
 * Whether the cited passage is loaded, and whether it still reads as cited: a passage whose
 * opening differs from the citation's was indexed anew since.
 */
function passageMarkState(preview: TextVersionPreview | null, loaded: Loaded): MarkState {
  const target = preview?.chunkIndex
  if (target == null) return 'none'
  const passage = loaded.passages.find((candidate) => candidate.chunkIndex === target)
  if (!passage) {
    // A passage merely outside the loaded window is still there; one the window or index bounds
    // should hold is gone.
    const firstLoaded = loaded.passages[0]?.chunkIndex
    const lastLoaded = loaded.passages.at(-1)?.chunkIndex
    const outsideIndex =
      loaded.first == null || loaded.last == null || target < loaded.first || target > loaded.last
    const insideWindow =
      firstLoaded != null && lastLoaded != null && target >= firstLoaded && target <= lastLoaded
    return outsideIndex || insideWindow ? 'not-found' : 'none'
  }
  const cited = preview?.anchor?.quoteStart
  const indexed = passage.anchor?.quoteStart
  if (cited && indexed && normalized(cited) !== normalized(indexed)) return 'changed'
  return 'marked'
}

function normalized(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function statusText(state: MarkState): string {
  switch (state) {
    case 'marked':
      return 'Fundstelle markiert.'
    case 'changed':
      return 'Das Dokument wurde seit dem Zitat neu indexiert – die markierte Stelle kann abweichen.'
    case 'not-found':
      return 'Die Fundstelle ist in der Textfassung nicht mehr enthalten.'
    default:
      return ''
  }
}

/** The passage at the reading line of `container`, counted from the top of its section heading. */
function chunkAtReadingLine(container: HTMLElement): number | null {
  const frame = container.getBoundingClientRect().top
  const entries = Array.from(container.querySelectorAll<HTMLElement>('[data-chunk-index]')).map(
    (block) => ({
      chunkIndex: Number(block.dataset.chunkIndex),
      position:
        (block.parentElement ?? block).getBoundingClientRect().top - frame + container.scrollTop,
    }),
  )
  return lastAtOrBefore(entries, readingLine(container))?.chunkIndex ?? null
}

function lastSectionAtOrBefore(
  sections: DocumentTextSection[],
  chunkIndex: number,
): DocumentTextSection | null {
  let found: DocumentTextSection | null = null
  for (const section of sections) {
    if (section.chunkIndex > chunkIndex) break
    found = section
  }
  return found
}

/**
 * Brings a section into view with its heading, which sits above the passage in the same wrapper,
 * and moves focus there, so keyboard and screen reader continue in the section.
 */
function showSection(block: HTMLElement) {
  ;(block.parentElement ?? block).scrollIntoView?.({ block: 'start' })
  block.focus({ preventScroll: true })
}

/** A spreadsheet passage as its table, any other as the indexed text. */
function PassageContent({ passage }: { passage: DocumentTextPassage }) {
  const table = useMemo(() => passageTable(passage.text, passage.location), [passage])
  return table ? <PassageTableView table={table} location={passage.location ?? ''} /> : passage.text
}

/** Outline level 1 is the dialog's h3, below the h2 title; deeper levels follow, up to h6. */
function headingTag(level: number): 'h3' | 'h4' | 'h5' | 'h6' {
  return (['h3', 'h4', 'h5', 'h6'] as const)[Math.min(Math.max(level, 1), 4) - 1]
}
