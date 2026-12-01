import type { TourAnchorName } from '@/shared/ui/a11y/tourAnchor'

/** One station of the quick tour: the element it explains and what the card says about it. */
export interface TourStep {
  id: string
  title: string
  text: string
  /** A quieter line below the text, e.g. where to find the tour again. */
  note?: string
  /** The element of the page the station rings. */
  anchor: TourAnchorName
  /** A second element rung together with the anchor, in one cutout around both. */
  alsoRing?: TourAnchorName
  /** The card stays above this element too, so it never covers the question field. */
  keepVisible?: TourAnchorName
}

export interface TourAudience {
  /** At least 900 px wide: rail and space column are on screen, not in the drawer. */
  isWide: boolean
  /** The anchors of the input's optional buttons that are on screen right now. */
  present: ReadonlySet<TourAnchorName>
}

const AGAIN = 'Den Rundgang starten Sie jederzeit wieder über Ihr Profil.'

const SPACES_TEXT =
  'Im privaten Bereich arbeiten nur Sie. Ein Space ist der Arbeitsraum Ihres Teams mit seinen Dokumenten und Prompts. Wählen Sie hier, wo Sie fragen; Ihre Chats sehen trotzdem nur Sie.'

const CHATS_TEXT =
  'Mit dem Plus beginnen Sie ein neues Thema, darunter finden Sie frühere Chats wieder; die Lupe durchsucht alle. Ihre Chats sieht niemand außer Ihnen.'

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/**
 * The text at the question field names the paper clip and the microphone only while they are on
 * screen; both depend on the installation.
 */
function askText(present: ReadonlySet<TourAnchorName>): string {
  const tools = [
    present.has('attach') ? 'mit der Büroklammer geben Sie eine eigene Datei mit' : null,
    present.has('dictate') ? 'mit dem Mikrofon sprechen Sie die Frage' : null,
  ].filter((part): part is string => part !== null)
  const toolSentence = tools.length > 0 ? ` ${capitalize(tools.join(', '))}.` : ''
  return `Fragen Sie hier, so wie Sie einen Menschen fragen würden.${toolSentence} „@Space-Wissen“ zeigt, worauf sich die Antwort stützt; tippen Sie @, wenn nur bestimmte Bibliotheken gelten sollen.`
}

/**
 * The three stations for this width, in order: where one works, where one asks, where the chats
 * are. Below 900 px spaces and chats sit in the drawer, so both stations point at its button.
 */
export function tourStepsFor({ isWide, present }: TourAudience): TourStep[] {
  const ask: TourStep = {
    id: 'ask',
    title: 'Fragen stellen',
    text: askText(present),
    anchor: 'chat-input',
    alsoRing: 'space-knowledge',
    keepVisible: 'space-knowledge',
  }
  if (isWide) {
    return [
      { id: 'spaces', title: 'Ihr Arbeitsbereich', text: SPACES_TEXT, anchor: 'spaces' },
      ask,
      { id: 'chats', title: 'Ihre Chats', text: CHATS_TEXT, note: AGAIN, anchor: 'chats' },
    ]
  }
  return [
    {
      id: 'spaces',
      title: 'Ihr Arbeitsbereich',
      text: 'Hinter diesem Knopf wählen Sie, wo Sie fragen. Im privaten Bereich arbeiten nur Sie. Ein Space ist der Arbeitsraum Ihres Teams mit seinen Dokumenten und Prompts; Ihre Chats sehen trotzdem nur Sie.',
      anchor: 'menu',
    },
    ask,
    {
      id: 'chats',
      title: 'Ihre Chats',
      text: `Ebenfalls hinter diesem Knopf: ${CHATS_TEXT}`,
      note: AGAIN,
      anchor: 'menu',
    },
  ]
}

/** The anchors whose mention in the stations depends on what is on screen. */
export const OPTIONAL_TOUR_ANCHORS: readonly TourAnchorName[] = ['attach', 'dictate']

/** Every tour has this many stations, at every width; the invitation announces it in words. */
export const TOUR_LENGTH = 3
