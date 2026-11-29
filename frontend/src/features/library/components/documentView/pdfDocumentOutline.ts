import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs'
import type { ChunkAnchor } from '@/shared/api/types'
import { containsQuote } from '../../utils/quoteMatch'
import type { OutlineNode } from '../PdfOutline'
import type { OutlineTarget } from './pdfGeometry'

/** Pages searched for the quote when the anchor names none (an outline PDF whose page was lost). */
const SEARCH_PAGE_LIMIT = 50

export interface Passage {
  from: number
  to: number
}

/** An outline entry with its destination resolved, where it resolves. */
export interface ResolvedNode extends OutlineNode {
  children: ResolvedNode[]
  destination: { pageNumber: number; destArray: unknown[] } | null
}

/** The pages a scan opens at: those of its frames, else the anchor's; never searched. */
export function scanPassage(
  pdf: PDFDocumentProxy,
  anchor: ChunkAnchor | null | undefined,
  frames: { from: number; to: number } | null,
): Passage | null {
  const from = frames?.from ?? anchor?.pageFrom
  if (from == null) return null
  const first = Math.min(Math.max(from, 1), pdf.numPages)
  const last = Math.min(Math.max(frames?.to ?? anchor?.pageTo ?? first, first), pdf.numPages)
  return { from: first, to: last }
}

/** The pages the anchor's passage spans, clamped to the document; searched when it names none. */
export async function passageOf(
  pdf: PDFDocumentProxy,
  anchor: ChunkAnchor | null | undefined,
): Promise<Passage | null> {
  let from = anchor?.pageFrom ?? null
  if (from === null && anchor?.quoteStart) from = await searchStartPage(pdf, anchor.quoteStart)
  if (from === null) return null
  const first = Math.min(Math.max(from, 1), pdf.numPages)
  const last = Math.min(Math.max(anchor?.pageTo ?? first, first), pdf.numPages)
  return { from: first, to: last }
}

/** The first page whose text holds `quote`, within {@link SEARCH_PAGE_LIMIT}; `null` without one. */
async function searchStartPage(pdf: PDFDocumentProxy, quote: string): Promise<number | null> {
  const last = Math.min(pdf.numPages, SEARCH_PAGE_LIMIT)
  for (let page = 1; page <= last; page++) {
    const pdfPage = await pdf.getPage(page)
    const content = await pdfPage.getTextContent()
    pdfPage.cleanup()
    const items = content.items.map((item) => ('str' in item ? item.str : ''))
    if (containsQuote(items, quote)) return page
  }
  return null
}

export interface PdfJsOutlineItem {
  title: string
  dest: string | unknown[] | null
  items: PdfJsOutlineItem[]
}

/** The outline with the page each entry points at, where its destination resolves to one. */
export async function toOutline(
  pdf: PDFDocumentProxy,
  items: PdfJsOutlineItem[],
): Promise<ResolvedNode[]> {
  return Promise.all(
    items.map(async (item) => {
      const [destination, children] = await Promise.all([
        resolveDestination(pdf, item.dest),
        toOutline(pdf, item.items ?? []),
      ])
      const node: ResolvedNode = {
        title: item.title,
        dest: item.dest,
        page: destination?.pageNumber ?? null,
        children,
        destination,
      }
      return node
    }),
  )
}

/** The resolved entries of `nodes` and everything below them, in reading order. */
export function outlineTargets(
  nodes: ResolvedNode[],
  targets: OutlineTarget[] = [],
): OutlineTarget[] {
  for (const node of nodes) {
    if (node.destination) targets.push({ node, ...node.destination })
    outlineTargets(node.children, targets)
  }
  return targets
}

async function resolveDestination(
  pdf: PDFDocumentProxy,
  dest: string | unknown[] | null,
): Promise<{ pageNumber: number; destArray: unknown[] } | null> {
  try {
    const explicit = typeof dest === 'string' ? await pdf.getDestination(dest) : dest
    if (!explicit) return null
    const target = explicit[0]
    if (typeof target === 'number') return { pageNumber: target + 1, destArray: explicit }
    if (target && typeof target === 'object') {
      const index = await pdf.getPageIndex(
        target as Parameters<PDFDocumentProxy['getPageIndex']>[0],
      )
      return { pageNumber: index + 1, destArray: explicit }
    }
  } catch {
    // an unresolvable destination only loses the entry's page, not the entry
  }
  return null
}
