import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { renderWithProviders } from '@/test/test-utils'
import { server } from '@/test/server'
import {
  mockTranscriptionAvailability,
  mockTranscriptionVocabulary,
} from '../mocks/transcriptionHandlers'
import TranscriptionVocabularySection from './TranscriptionVocabularySection'

const feature = vi.hoisted(() => ({ enabled: true }))
vi.mock('@/shared/session/useFeatureEnabled', () => ({
  useFeatureEnabled: () => feature.enabled,
}))

describe('TranscriptionVocabularySection', () => {
  beforeEach(() => {
    feature.enabled = true
    mockTranscriptionVocabulary.value = 'Referat Z 4'
  })

  afterEach(() => {
    mockTranscriptionVocabulary.value = ''
    mockTranscriptionAvailability.available = true
  })

  // regression guard for #3955: without usable dictation the list is only shown while there is one to see and clear.
  it('is not shown while dictation is not usable and the own list is empty', async () => {
    mockTranscriptionAvailability.available = false
    mockTranscriptionVocabulary.value = ''
    let answered = false
    server.use(
      http.get('/api/v1/me/transcription-vocabulary', () => {
        answered = true
        return HttpResponse.json({ vocabulary: '' })
      }),
    )
    renderWithProviders(<TranscriptionVocabularySection />)

    // the decision falls with the answer for the own list
    await waitFor(() => expect(answered).toBe(true))
    for (let tick = 0; tick < 5; tick++) await new Promise((resolve) => setTimeout(resolve, 0))
    expect(screen.queryByText('Spracheingabe')).not.toBeInTheDocument()
  })

  it('keeps an existing list visible while dictation is not usable', async () => {
    mockTranscriptionAvailability.available = false
    renderWithProviders(<TranscriptionVocabularySection />)

    const field = await screen.findByLabelText('Begriffsliste')
    await waitFor(() => expect(field).toHaveValue('Referat Z 4'))
  })

  it('is not shown while the operation has switched off speech input', () => {
    feature.enabled = false
    renderWithProviders(<TranscriptionVocabularySection />)

    expect(screen.queryByText('Spracheingabe')).not.toBeInTheDocument()
  })

  it('loads and saves the own list', async () => {
    const user = userEvent.setup()
    renderWithProviders(<TranscriptionVocabularySection />)

    const field = await screen.findByLabelText('Begriffsliste')
    await waitFor(() => expect(field).toHaveValue('Referat Z 4'))
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Verwerfen' })).not.toBeInTheDocument()

    await user.type(field, ', Az. 12-345')
    await user.click(screen.getByRole('button', { name: 'Speichern' }))

    await waitFor(() => expect(mockTranscriptionVocabulary.value).toBe('Referat Z 4, Az. 12-345'))
    // saved: nothing is left to discard
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Verwerfen' })).not.toBeInTheDocument(),
    )
  })

  it('does not send a list over the cap', async () => {
    const user = userEvent.setup()
    renderWithProviders(<TranscriptionVocabularySection />)

    const field = await screen.findByLabelText('Begriffsliste')
    await waitFor(() => expect(field).toHaveValue('Referat Z 4'))
    await user.clear(field)
    await user.click(field)
    await user.paste('x'.repeat(501))

    expect(screen.getByText(/Höchstens 500 Zeichen/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(mockTranscriptionVocabulary.value).toBe('Referat Z 4')
    expect(field).toBeInvalid()
  })
})
