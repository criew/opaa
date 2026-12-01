import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { renderWithProviders, waitForDialogClosed } from '@/test/test-utils'
import { server } from '@/test/server'
import {
  mockTranscriptionAvailability,
  mockTranscriptionVocabulary,
} from '../mocks/transcriptionHandlers'
import TranscriptionVocabularySection from './TranscriptionVocabularySection'
import { joinVocabularyTerms, vocabularyTermError, vocabularyTerms } from './vocabularyTerms'

const feature = vi.hoisted(() => ({ enabled: true }))
vi.mock('@/shared/session/useFeatureEnabled', () => ({
  useFeatureEnabled: () => feature.enabled,
}))

function termRows() {
  return screen.getAllByRole('row').slice(1)
}

describe('TranscriptionVocabularySection', () => {
  beforeEach(() => {
    feature.enabled = true
    mockTranscriptionVocabulary.value = 'Referat Z 4, AO'
  })

  afterEach(() => {
    mockTranscriptionVocabulary.value = ''
    mockTranscriptionAvailability.available = true
  })

  // the tab decides whether there is a list to show (useVocabularyOffered); in it the list stays usable
  it('keeps an existing list usable while dictation is not usable', async () => {
    mockTranscriptionAvailability.available = false
    renderWithProviders(<TranscriptionVocabularySection />)

    expect(await screen.findByText('Referat Z 4')).toBeInTheDocument()
    expect(screen.getByLabelText('Begriff')).toBeEnabled()
  })

  it('is not shown while the operation has switched off speech input', () => {
    feature.enabled = false
    renderWithProviders(<TranscriptionVocabularySection />)

    expect(screen.queryByLabelText('Begriff')).not.toBeInTheDocument()
  })

  it('shows the stored list as one row per term, with the used share of the cap', async () => {
    renderWithProviders(<TranscriptionVocabularySection />)

    expect(await screen.findByText('Referat Z 4')).toBeInTheDocument()
    expect(screen.getByText('AO')).toBeInTheDocument()
    expect(termRows()).toHaveLength(2)
    expect(screen.getByText('15 von 500 Zeichen der Liste belegt.')).toBeInTheDocument()
  })

  it('adds a term with „Hinzufügen“ and with Enter, saving the comma-separated list', async () => {
    const user = userEvent.setup()
    renderWithProviders(<TranscriptionVocabularySection />)

    const field = await screen.findByLabelText('Begriff')
    await user.type(field, 'Grunderwerbsteuer')
    await user.click(screen.getByRole('button', { name: 'Hinzufügen' }))
    await waitFor(() =>
      expect(mockTranscriptionVocabulary.value).toBe('Referat Z 4, AO, Grunderwerbsteuer'),
    )
    expect(field).toHaveValue('')

    await user.type(field, 'BZSt{Enter}')
    await waitFor(() =>
      expect(mockTranscriptionVocabulary.value).toBe('Referat Z 4, AO, Grunderwerbsteuer, BZSt'),
    )
    expect(await screen.findByText('BZSt')).toBeInTheDocument()
  })

  it('names at the field why a term is refused, without saving', async () => {
    const user = userEvent.setup()
    renderWithProviders(<TranscriptionVocabularySection />)

    const field = await screen.findByLabelText('Begriff')
    await user.click(screen.getByRole('button', { name: 'Hinzufügen' }))
    expect(screen.getByText('Bitte einen Begriff eingeben.')).toBeInTheDocument()
    expect(field).toBeInvalid()

    await user.type(field, 'ao')
    await user.click(screen.getByRole('button', { name: 'Hinzufügen' }))
    expect(screen.getByText('Diesen Begriff enthält die Liste schon.')).toBeInTheDocument()

    await user.clear(field)
    await user.type(field, 'A, B')
    await user.click(screen.getByRole('button', { name: 'Hinzufügen' }))
    expect(screen.getByText(/Ein Begriff enthält kein Komma/)).toBeInTheDocument()
    expect(mockTranscriptionVocabulary.value).toBe('Referat Z 4, AO')
  })

  it('edits a term in a dialog from the row menu', async () => {
    const user = userEvent.setup()
    renderWithProviders(<TranscriptionVocabularySection />)

    await user.click(await screen.findByRole('button', { name: 'Weitere Aktionen für „AO“' }))
    await user.click(screen.getByRole('menuitem', { name: 'Bearbeiten' }))
    const dialog = await screen.findByRole('dialog', { name: '„AO“ bearbeiten' })
    const field = within(dialog).getByLabelText('Begriff')
    await user.clear(field)
    await user.type(field, 'Abgabenordnung')
    await user.click(within(dialog).getByRole('button', { name: 'Speichern' }))

    await waitForDialogClosed()
    expect(mockTranscriptionVocabulary.value).toBe('Referat Z 4, Abgabenordnung')
  })

  it('removes a term from the row menu', async () => {
    const user = userEvent.setup()
    renderWithProviders(<TranscriptionVocabularySection />)

    await user.click(
      await screen.findByRole('button', { name: 'Weitere Aktionen für „Referat Z 4“' }),
    )
    await user.click(screen.getByRole('menuitem', { name: 'Entfernen' }))

    await waitFor(() => expect(mockTranscriptionVocabulary.value).toBe('AO'))
    await waitFor(() => expect(screen.queryByText('Referat Z 4')).not.toBeInTheDocument())
  })

  // regression guard for #3954: a compact list from the former text field must stay changeable near the cap
  it('removes a term from a compact list of 499 characters without passing the cap', async () => {
    const terms = Array.from({ length: 100 }, (_, i) => `b${String(i).padStart(3, '0')}`)
    mockTranscriptionVocabulary.value = terms.join(',')
    expect(mockTranscriptionVocabulary.value).toHaveLength(499)
    const user = userEvent.setup()
    renderWithProviders(<TranscriptionVocabularySection />)

    await user.click(await screen.findByRole('button', { name: 'Weitere Aktionen für „b000“' }))
    await user.click(screen.getByRole('menuitem', { name: 'Entfernen' }))

    await waitFor(() => expect(mockTranscriptionVocabulary.value).toBe(terms.slice(1).join(',')))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('494 von 500 Zeichen der Liste belegt.')).toBeInTheDocument()
  })

  it('keeps what was typed on while a new term was being saved', async () => {
    let release = () => {}
    server.use(
      http.put('/api/v1/me/transcription-vocabulary', async ({ request }) => {
        const { vocabulary } = (await request.json()) as { vocabulary: string }
        await new Promise<void>((resolve) => {
          release = resolve
        })
        mockTranscriptionVocabulary.value = vocabulary
        return HttpResponse.json({ vocabulary })
      }),
    )
    const user = userEvent.setup()
    renderWithProviders(<TranscriptionVocabularySection />)

    const field = await screen.findByLabelText('Begriff')
    await screen.findByText('Referat Z 4')
    await user.type(field, 'BZSt{Enter}')
    await waitFor(() => expect(field).toHaveValue('BZSt'))
    await user.clear(field)
    await user.type(field, 'GrStG')
    release()

    await waitFor(() => expect(mockTranscriptionVocabulary.value).toBe('Referat Z 4, AO, BZSt'))
    expect(await screen.findByText('BZSt')).toBeInTheDocument()
    expect(field).toHaveValue('GrStG')
  })

  it('locks the row menus while a change is being saved, so no change overwrites another', async () => {
    mockTranscriptionVocabulary.value = 'A, B, C'
    let release: () => void = () => undefined
    server.use(
      http.put('/api/v1/me/transcription-vocabulary', async ({ request }) => {
        const body = (await request.json()) as { vocabulary: string }
        await new Promise<void>((resolve) => {
          release = resolve
        })
        mockTranscriptionVocabulary.value = body.vocabulary
        return HttpResponse.json({ vocabulary: body.vocabulary })
      }),
    )
    const user = userEvent.setup()
    renderWithProviders(<TranscriptionVocabularySection />)

    await user.click(await screen.findByRole('button', { name: 'Weitere Aktionen für „A“' }))
    await user.click(screen.getByRole('menuitem', { name: 'Entfernen' }))

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Weitere Aktionen für „B“' })).toBeDisabled(),
    )
    release()
    await waitFor(() => expect(mockTranscriptionVocabulary.value).toBe('B, C'))
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Weitere Aktionen für „B“' })).toBeEnabled(),
    )
  })

  it('keeps a failed removal at the list', async () => {
    server.use(
      http.put('/api/v1/me/transcription-vocabulary', () =>
        HttpResponse.json({ error: 'Server nicht erreichbar' }, { status: 503 }),
      ),
    )
    const user = userEvent.setup()
    renderWithProviders(<TranscriptionVocabularySection />)

    await user.click(await screen.findByRole('button', { name: 'Weitere Aktionen für „AO“' }))
    await user.click(screen.getByRole('menuitem', { name: 'Entfernen' }))

    expect(await screen.findByText(/„AO“ konnte nicht entfernt werden/)).toBeInTheDocument()
    expect(screen.getByText('AO')).toBeInTheDocument()
  })

  it('says so when the list is empty', async () => {
    mockTranscriptionVocabulary.value = ''
    renderWithProviders(<TranscriptionVocabularySection />)

    expect(await screen.findByText('Noch keine Begriffe.')).toBeInTheDocument()
  })
})

describe('vocabularyTerms', () => {
  it('reads the comma-separated list and keeps a sentence without commas as one term', () => {
    expect(vocabularyTerms(' Referat Z 4 ,, AO ,')).toEqual(['Referat Z 4', 'AO'])
    expect(vocabularyTerms('Der Bescheid nach AO')).toEqual(['Der Bescheid nach AO'])
    expect(vocabularyTerms('')).toEqual([])
  })

  it('refuses a term that would make the list longer than 500 characters', () => {
    const terms = ['x'.repeat(495)]
    expect(vocabularyTermError(terms, 'abc')).toBeUndefined()
    // past the cap with „, “, the bare comma still fits
    expect(vocabularyTermError(terms, 'abcd')).toBeUndefined()
    expect(vocabularyTermError(terms, 'abcde')).toMatch(/höchstens 500 Zeichen/)
  })

  it('joins compactly only where „, “ would pass the cap, and the check measures the same', () => {
    expect(joinVocabularyTerms(['AO', 'BZSt'])).toBe('AO, BZSt')
    const terms = Array.from({ length: 100 }, (_, i) => `b${String(i).padStart(3, '0')}`)
    expect(joinVocabularyTerms(terms)).toBe(terms.join(','))
    expect(vocabularyTermError(terms, 'x')).toMatch(/höchstens 500 Zeichen/)
    expect(vocabularyTermError(terms.slice(1), 'x')).toBeUndefined()
  })

  it('lets a term keep its own spelling when edited', () => {
    expect(vocabularyTermError(['AO', 'BZSt'], 'ao', 0)).toBeUndefined()
    expect(vocabularyTermError(['AO', 'BZSt'], 'bzst', 0)).toBe(
      'Diesen Begriff enthält die Liste schon.',
    )
  })
})
