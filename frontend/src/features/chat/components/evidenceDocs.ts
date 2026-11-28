import type { CitationIndex } from '@/shared/ui/markdown/citations'
import { metadataFilterMatchLabel } from '@/shared/ui/markdown/citations'
import type {
  ChunkAnchor,
  SourceBlockReason,
  SourceFreeze,
  SourceReference,
  SourceTypeKey,
} from '@/shared/api/types'
import { isRecognizedText } from '@/shared/utils/recognizedText'
import { formatDate } from '@/shared/utils/formatDate'

export interface EvidenceDoc {
  fileName: string
  numbers: number[]
  cited: boolean
  /** The row's index in {@link CitationIndex.docs}; undefined for an uncited source. */
  docIndex?: number
  /** The Fundorte of this row's footnotes ("S. 2–4 · Abschn. Fristsetzung"). */
  locations: string[]
  /** Where „Dokument öffnen“ jumps: the anchor of the row's first cited passage. */
  anchor?: ChunkAnchor | null
  /** SHA-256 of the original as indexed when the answer was given. */
  contentSha256?: string | null
  /** The row's first cited passage - where a Textfassung opens. */
  chunkIndex?: number
  /** False when the backend's deterministic check found at least one citation naming this
   *  source that does not match the chunks actually retrieved for this answer. */
  citationValid: boolean
  /** Present when the source's library was not updated when the answer was given. */
  freeze?: SourceFreeze | null
  /** The source came from one of the caller's private libraries. */
  privateSource: boolean
  sourceEntryUrl?: string | null
  /** Openable via GET /documents/{id}/content for every sourceType; undefined for a synthetic
   *  entry. */
  documentId?: string | null
  /** The source is a file sent with a question of this chat, not a library document. */
  attachment?: boolean
  sourceType?: SourceTypeKey | null
  /** The remote source URL for sourceType HTTP_DIRECTORY/RSS_FEED, mirroring
   *  LibraryDocumentResponse.sourceUrl - handed to the opener, not shown in the row. */
  sourceUrl?: string | null
  /** "ohne Angabe" for a hit the Leerwert rule kept under an active filter. */
  filterMatchLabel?: string
  /** The source's passages were read by text recognition from a scan. */
  recognizedText: boolean
}

/** What happens to a source that is not updated, by the reason the backend reports. */
const FREEZE_REASONS: Record<SourceBlockReason, string> = {
  TYPE_LOCKED: 'die Quelle ist gesperrt und wird nicht mehr aktualisiert',
  PROFILE_LOCKED: 'die Quelle ist gesperrt und wird nicht mehr aktualisiert',
  PROFILE_REQUIRED:
    'die Quelle ist gesperrt, bis sie einem Zugang zugeordnet ist, und wird nicht mehr aktualisiert',
  NOT_CONNECTED: 'die Verbindung zur Quelle ist getrennt, der Inhalt wird nicht aktualisiert',
  ACCESS_REMOVED: 'der Zugang der Quelle wurde entfernt, der Inhalt wird nicht aktualisiert',
  OWNER_DEACTIVATED:
    'das Konto der Besitzerin ist deaktiviert, der Inhalt wird nicht aktualisiert und nach Ablauf der Löschfrist gelöscht',
  DORMANT: 'die Verbindung der Quelle ruht, der Inhalt wird nicht aktualisiert',
  TARGET_OUTSIDE_PROFILE:
    'die Adresse der Quelle liegt außerhalb ihres Zugangs, der Inhalt wird nicht aktualisiert',
  EXPIRED: 'die Anmeldung an der Quelle ist abgelaufen, der Inhalt wird nicht aktualisiert',
}

/**
 * „Stand vom …“ for a source whose library was frozen when the answer was given: last successful
 * run, what happens to the content and who is in charge, all from the backend.
 */
export function freezeNotice(freeze: SourceFreeze): string {
  const date = freeze.asOf ? formatDate(freeze.asOf) : 'unbekannt'
  return `Stand vom ${date} – ${FREEZE_REASONS[freeze.block.reason]} (zuständig: ${freeze.block.responsible})`
}

/**
 * The rows of the Belegfenster: cited documents in citation order, then the uncited ones in
 * pipeline order. `shown` hides the filter mark where metadata is switched off (ADR-0044).
 */
export function evidenceDocs(
  citations: CitationIndex,
  shown: (source: SourceReference | undefined) => SourceReference | undefined,
): EvidenceDoc[] {
  const cited: EvidenceDoc[] = citations.docs.map((doc, docIndex) => ({
    fileName: doc.fileName,
    numbers: doc.numbers,
    cited: true,
    docIndex,
    locations: doc.locations,
    anchor: doc.anchors[0] ?? null,
    contentSha256: doc.source?.contentSha256,
    chunkIndex: openingChunk(doc),
    citationValid: doc.source?.citationValid !== false,
    freeze: doc.source?.freeze ?? null,
    privateSource: doc.source?.privateSource === true,
    sourceEntryUrl: doc.source?.sourceEntryUrl,
    documentId: doc.source?.documentId,
    attachment: doc.source?.attachment === true,
    sourceType: doc.source?.sourceType,
    sourceUrl: doc.source?.sourceUrl,
    filterMatchLabel: metadataFilterMatchLabel(shown(doc.source)),
    recognizedText: readByTextRecognition(doc.source),
  }))
  const uncited: EvidenceDoc[] = citations.uncited.map((source) => ({
    fileName: source.fileName,
    numbers: [],
    cited: false,
    locations: [],
    citationValid: source.citationValid !== false,
    freeze: source.freeze ?? null,
    privateSource: source.privateSource === true,
    sourceEntryUrl: source.sourceEntryUrl,
    documentId: source.documentId,
    attachment: source.attachment === true,
    sourceType: source.sourceType,
    sourceUrl: source.sourceUrl,
    filterMatchLabel: metadataFilterMatchLabel(shown(source)),
    recognizedText: readByTextRecognition(source),
  }))
  // Never reordered by relevanceScore: a persisted message may carry a legacy raw score.
  return [...cited, ...uncited]
}

/** Whether any retrieved passage of `source` carries an anchor from text recognition. */
function readByTextRecognition(source: SourceReference | undefined): boolean {
  return (source?.chunkLocations ?? []).some((location) => isRecognizedText(location.anchor))
}

/**
 * The passage a Textfassung opens at: the one whose anchor the row carries, so passage and anchor
 * belong to the same footnote; without an anchor, the row's first cited passage.
 */
function openingChunk(doc: CitationIndex['docs'][number]): number | undefined {
  const anchor = doc.anchors[0]
  if (anchor) {
    const located = doc.source?.chunkLocations?.find((entry) => entry.anchor === anchor)
    if (located) return located.chunkIndex
  }
  return doc.chunkIndexes[0]
}
