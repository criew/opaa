import type { PDFViewer as PdfJsViewer } from 'pdfjs-dist/legacy/web/pdf_viewer.mjs'
import type { OutlineNode } from '../PdfOutline'
import { horizontalOffset, lastAtOrBefore, readingLine } from './readingPosition'

/** Where an outline entry leads: its page and pdf.js's explicit destination there. */
export interface OutlineTarget {
  node: OutlineNode
  pageNumber: number
  destArray: unknown[]
}

/** The page and the outline entry at the reading line; both shown as current. */
export interface Reading {
  page: number
  node: OutlineNode | null
}

/** The bounds of `element` in the scrolled content of `container`. */
export function contentRect(element: Element, container: HTMLElement) {
  const box = element.getBoundingClientRect()
  const frame = container.getBoundingClientRect()
  const left = box.left - frame.left - container.clientLeft + container.scrollLeft
  const top = box.top - frame.top - container.clientTop + container.scrollTop
  return { left, top, right: left + box.width, width: box.width }
}

/** The page and the outline entry at the reading line of the view. */
export function readingAt(
  container: HTMLElement,
  viewer: PdfJsViewer,
  targets: OutlineTarget[],
  line = readingLine(container),
): Reading {
  const count = viewer.pagesCount
  if (!count) return { page: 1, node: null }
  const tops = new Map<number, number>()
  const topOf = (pageNumber: number) => {
    let top = tops.get(pageNumber)
    if (top === undefined) {
      const div = viewer.getPageView(pageNumber - 1)?.div
      top = div ? contentRect(div, container).top : 0
      tops.set(pageNumber, top)
    }
    return top
  }
  // pages run top to bottom: the last one starting at or above the line holds it
  let low = 1
  let high = count
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (topOf(middle) <= line) low = middle
    else high = middle - 1
  }
  const entries = targets.map((target) => ({
    node: target.node,
    position: topOf(target.pageNumber) + destinationY(viewer, target),
  }))
  return { page: low, node: lastAtOrBefore(entries, line)?.node ?? null }
}

/** How far down its page an outline entry points, in CSS pixels; the page top if it names none. */
function destinationY(viewer: PdfJsViewer, target: OutlineTarget): number {
  const view = viewer.getPageView(target.pageNumber - 1)
  if (!view) return 0
  const [, kind, ...args] = target.destArray as [unknown, { name?: string } | null, ...unknown[]]
  const name = kind?.name
  const y =
    name === 'XYZ'
      ? args[1]
      : name === 'FitH' || name === 'FitBH'
        ? args[0]
        : name === 'FitR'
          ? args[3]
          : null
  if (typeof y !== 'number') return 0
  const offset = view.viewport.convertToViewportPoint(0, y)[1]
  return Math.min(Math.max(offset, 0), view.viewport.height)
}

/** Where across its page an outline entry points, in CSS pixels; `null` if it names no place. */
export function destinationX(viewer: PdfJsViewer, target: OutlineTarget): number | null {
  const view = viewer.getPageView(target.pageNumber - 1)
  const [, kind, x] = target.destArray as [unknown, { name?: string } | null, unknown]
  const name = kind?.name
  if (!view || typeof x !== 'number') return null
  if (name !== 'XYZ' && name !== 'FitR' && name !== 'FitV' && name !== 'FitBV') return null
  return view.viewport.convertToViewportPoint(x, 0)[0]
}

/**
 * Scrolls the view across so that page `pageNumber` shows as fully as it fits (see
 * {@link horizontalOffset}), keeping `target` - a mark on the page or a position across it - in
 * view. pdf.js would scroll a destination's left edge to the view's left edge instead, which on a
 * page narrower than the widest one cuts off what lies to its left.
 */
export function alignPage(
  container: HTMLElement,
  viewer: PdfJsViewer,
  pageNumber: number,
  target?: HTMLElement | number | null,
) {
  const div = viewer.getPageView(pageNumber - 1)?.div
  if (!div) return
  const page = contentRect(div, container)
  let mark: { left: number; right: number } | null = null
  if (typeof target === 'number') mark = { left: page.left + target, right: page.left + target }
  else if (target) mark = contentRect(target, container)
  container.scrollLeft = horizontalOffset({
    pageLeft: page.left,
    pageWidth: page.width,
    viewWidth: container.clientWidth,
    target: mark,
  })
}

/** The text items of a rendered page's text layer, in reading order. */
export function textSpans(pageDiv: HTMLElement): HTMLElement[] {
  return Array.from(pageDiv.querySelectorAll<HTMLElement>('.textLayer span')).filter(
    (span) => !span.classList.contains('markedContent') && span.getAttribute('role') !== 'img',
  )
}
