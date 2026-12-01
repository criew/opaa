import { describe, expect, it } from 'vitest'
import type { TourAnchorName } from '@/shared/ui/a11y/tourAnchor'
import { OPTIONAL_TOUR_ANCHORS, TOUR_LENGTH, tourStepsFor } from './tourSteps'

const ALL_OPTIONAL: ReadonlySet<TourAnchorName> = new Set(OPTIONAL_TOUR_ANCHORS)
const NONE: ReadonlySet<TourAnchorName> = new Set()

const steps = (isWide: boolean, present = ALL_OPTIONAL) => tourStepsFor({ isWide, present })

describe('tourStepsFor', () => {
  it('has three stations at every width: where one works, asks and finds the chats', () => {
    for (const isWide of [true, false]) {
      for (const present of [ALL_OPTIONAL, NONE]) {
        const titles = steps(isWide, present).map((step) => step.title)
        expect(titles).toEqual(['Ihr Arbeitsbereich', 'Fragen stellen', 'Ihre Chats'])
        expect(titles).toHaveLength(TOUR_LENGTH)
      }
    }
  })

  it('points at the space column and the chat list from 900 px on, at the menu button below', () => {
    expect(steps(true).map((step) => step.anchor)).toEqual(['spaces', 'chat-input', 'chats'])
    expect(steps(false).map((step) => step.anchor)).toEqual(['menu', 'chat-input', 'menu'])
    expect(steps(false)[0].text).toMatch(/^Hinter diesem Knopf/)
    expect(steps(false)[2].text).toMatch(/^Ebenfalls hinter diesem Knopf/)
  })

  it('rings the question field together with "@Space-Wissen" and keeps the card above both', () => {
    const ask = steps(true)[1]
    expect(ask.alsoRing).toBe('space-knowledge')
    expect(ask.keepVisible).toBe('space-knowledge')
    expect(ask.text).toContain('„@Space-Wissen“ zeigt, worauf sich die Antwort stützt')
  })

  it('names paper clip and microphone only while they are on screen', () => {
    expect(steps(true)[1].text).toContain(
      'Mit der Büroklammer geben Sie eine eigene Datei mit, mit dem Mikrofon sprechen Sie die Frage.',
    )
    const onlyMic = steps(true, new Set<TourAnchorName>(['dictate']))[1].text
    expect(onlyMic).toContain('Mit dem Mikrofon sprechen Sie die Frage.')
    expect(onlyMic).not.toContain('Büroklammer')
    const neither = steps(true, NONE)[1].text
    expect(neither).not.toMatch(/Büroklammer|Mikrofon/)
    expect(neither).toMatch(/^Fragen Sie hier, so wie Sie einen Menschen fragen würden\. „@/)
  })

  it('says once, at the chats, that they stay private, and where the tour starts again', () => {
    for (const isWide of [true, false]) {
      const [spaces, , chats] = steps(isWide)
      expect(spaces.text).not.toContain('Chats')
      expect(chats.text).toContain('Ihre Chats sieht niemand außer Ihnen.')
      expect(chats.note).toBe(
        'Rundgang und Tipps finden Sie jederzeit unter Profil → Einstellungen.',
      )
    }
  })
})
