import { findTourAnchor, hasTipTrigger, type TourAnchorName } from '@/shared/ui/a11y/tourAnchor'
import type { Tip } from '@/shared/session/types'

/** What decides whether a tip is relevant right now. */
export interface TipSituation {
  pathname: string
  isSystemAdmin: boolean
}

/** One context tip: where it points, what it says and when it is relevant. */
export interface ContextTipDefinition {
  tip: Tip
  title: string
  /** The text, built when the tip shows: it may name what is on screen. */
  text: () => string
  anchor: TourAnchorName
  /** The card stays above this element while it is on screen, so the tip never covers it. */
  clearOf?: TourAnchorName
  relevant: (situation: TipSituation) => boolean
}

/** Whether the element `name` is rendered with a layout box. */
export const onScreen = (name: TourAnchorName) =>
  (findTourAnchor(name)?.getClientRects().length ?? 0) > 0

/** The context tips in order of precedence; at most one shows at a time. */
export const CONTEXT_TIPS: readonly ContextTipDefinition[] = [
  {
    tip: 'CHECK_SOURCES',
    title: 'Belege prüfen',
    text: () =>
      'Die kleinen Zahlen zeigen, woher eine Aussage stammt. Klicken Sie auf eine Zahl – das Belegfenster öffnet genau die Stelle im Dokument.',
    anchor: 'citation',
    relevant: () => true,
  },
  {
    tip: 'NARROW_SEARCH',
    title: 'Suche eingrenzen',
    text: () =>
      onScreen('filter')
        ? 'Nichts gefunden? Tippen Sie @, um nur in bestimmten Bibliotheken zu suchen, oder grenzen Sie mit „Filter“ nach Dokumentart oder Zeitraum ein.'
        : 'Nichts gefunden? Tippen Sie @, um nur in bestimmten Bibliotheken zu suchen.',
    anchor: 'space-knowledge',
    relevant: () => hasTipTrigger('answer-without-sources'),
  },
  {
    tip: 'PROMPTS',
    title: 'Fertige Prompts nutzen',
    text: () =>
      'In diesem Space gibt es Prompts: fertige Fragen und Anweisungen. Tippen Sie am Anfang einer Zeile / und wählen Sie einen aus.',
    anchor: 'prompts',
    clearOf: 'space-knowledge',
    relevant: () => hasTipTrigger('space-prompts'),
  },
  {
    tip: 'NOTIFICATIONS',
    title: 'Neue Benachrichtigung',
    text: () =>
      'Die Glocke meldet, wenn sich für Sie etwas ändert, etwa wenn ein Zugang bald abläuft. Ein Klick zeigt die Meldung.',
    anchor: 'notifications',
    relevant: () => hasTipTrigger('unread-notifications'),
  },
  {
    tip: 'CATALOG',
    title: 'Wissen im Katalog',
    text: () =>
      'Im Katalog finden Sie alle Bibliotheken, die Sie lesen dürfen, und alle Prompts. Von hier aus fügen Sie sie einem Space hinzu oder legen neue an.',
    anchor: 'catalog',
    relevant: ({ pathname }) => pathname === '/catalog' || pathname.startsWith('/catalog/'),
  },
  {
    tip: 'ADMINISTRATION',
    title: 'Systemverwaltung',
    text: () =>
      'Hier richten Sie opaa für alle ein: Konten, Gruppen und die KI-Modelle. Diesen Bereich sehen nur Personen aus der Systemverwaltung.',
    anchor: 'admin',
    relevant: ({ pathname, isSystemAdmin }) =>
      isSystemAdmin && (pathname === '/admin' || pathname.startsWith('/admin/')),
  },
]

/** The first unseen tip that is relevant now and whose element is on screen, else null. */
export function pickContextTip(
  seen: readonly Tip[],
  situation: TipSituation,
): ContextTipDefinition | null {
  return (
    CONTEXT_TIPS.find(
      (definition) =>
        !seen.includes(definition.tip) &&
        definition.relevant(situation) &&
        onScreen(definition.anchor),
    ) ?? null
  )
}
