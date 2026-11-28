import type { ChunkAnchor } from '@/shared/api/types'
import { isRecognizedText, RECOGNIZED_TEXT_NOTICE } from '@/shared/utils/recognizedText'
import { NO_ANCHOR_NOTICE } from '../../utils/textPassage'
import { framedPages } from '../../utils/recognizedRegions'

/** `framed` and `page-only` belong to a scan: frames drawn, or only its page opened. */
export type MarkState =
  'none' | 'pending' | 'marked' | 'not-found' | 'no-anchor' | 'framed' | 'page-only'

export function initialMarkState(anchor: ChunkAnchor | null | undefined): MarkState {
  if (anchor === null) return 'no-anchor'
  if (isRecognizedText(anchor)) return framedPages(anchor) ? 'pending' : 'page-only'
  return anchor?.quoteStart ? 'pending' : 'none'
}

/** A scan's status line, visible: the reader compares frame and recognized text with the scan. */
export function scanStatusText(
  markState: MarkState,
  changed: boolean,
  anchor: ChunkAnchor | null | undefined,
): string {
  if (changed) {
    return markState === 'page-only'
      ? 'Das Original wurde seit der Antwort geändert – die Fundseite kann abweichen.'
      : 'Das Original wurde seit der Antwort geändert – der Rahmen kann abweichen.'
  }
  const frames = framedPages(anchor)
  if (markState === 'framed' && frames) {
    const pages =
      frames.from === frames.to
        ? `auf Seite ${frames.from}`
        : `auf den Seiten ${frames.from}–${frames.to}`
    return `Fundstelle ${pages} umrahmt. ${RECOGNIZED_TEXT_NOTICE}.`
  }
  if (markState === 'page-only') {
    const where =
      anchor?.pageFrom != null ? `Fundstelle auf Seite ${anchor.pageFrom}, im Scan` : 'Im Scan'
    return `${where} nicht umrahmt. ${RECOGNIZED_TEXT_NOTICE}.`
  }
  return ''
}

/** What the status line says: warnings visibly, a found passage for screen readers only. */
export function statusText(
  markState: MarkState,
  changed: boolean,
  pageKnown: boolean,
  page: number,
) {
  if (changed)
    return 'Das Original wurde seit der Antwort geändert – die Markierung kann abweichen.'
  if (markState === 'not-found') {
    return pageKnown
      ? 'Die Fundstelle wurde im Original nicht gefunden – angezeigt wird die Fundseite.'
      : 'Die Fundstelle wurde im Original nicht gefunden.'
  }
  if (markState === 'no-anchor') return NO_ANCHOR_NOTICE
  return markState === 'marked' ? `Fundstelle auf Seite ${page} markiert.` : ''
}
