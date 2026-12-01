import { act, render, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { server } from '@/test/server'
import { setMockAuthState } from '@/test/test-utils'
import { useAuthStore } from '@/shared/session/authStore'
import type { AuthUser } from '@/shared/session/types'
import { TIP_TRIGGER_ATTRIBUTE } from '@/shared/ui/a11y/tourAnchor'
import { useLibraryStore } from '@/features/library'
import { useSpaceStore } from '@/features/space'
import ChatInput from './ChatInput'
import { useChatStore } from '../stores/chatStore'

const USER: AuthUser = {
  id: 'mock-user-id',
  email: 'erika.muster@example.org',
  displayName: 'Erika Muster',
  systemRole: 'USER',
  tipsEnabled: true,
  seenTips: [],
}

/** Every request for the prompts on offer. */
function recordPromptLoads(): string[] {
  const seen: string[] = []
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url)
    if (url.pathname === '/api/v1/prompts/available') seen.push(url.searchParams.get('spaceId')!)
  })
  return seen
}

const field = () => screen.getByRole('textbox').closest(`.MuiTextField-root`)

/** The chat input marks the context tip about prompts only where the space really offers some. */
describe('ChatInput: trigger of the prompts tip', () => {
  beforeEach(() => {
    setMockAuthState({ features: { quickTour: true, promptLibraries: true } })
    useAuthStore.setState({ user: USER })
    useChatStore.setState({
      scope: 'all',
      referencedLibraryIds: [],
      spaceId: 'space-engineering',
      chatId: null,
      metadataFilter: null,
    })
    useLibraryStore.setState({ libraries: [], libraryDetails: {}, isLoading: false, error: null })
    useSpaceStore.setState({
      assetAssociations: [],
      hasAssetAssociations: false,
      hasKnowledge: false,
      hasReadableKnowledge: false,
      isLoadingAssetAssociations: false,
      assetAssociationsSpaceId: 'space-engineering',
    })
  })

  afterEach(() => server.events.removeAllListeners())

  it('marks the field in a space with prompts', async () => {
    render(<ChatInput onSend={() => undefined} />)

    await waitFor(() => expect(field()).toHaveAttribute(TIP_TRIGGER_ATTRIBUTE, 'space-prompts'))
  })

  it('leaves the field unmarked in a space without prompts', async () => {
    const loads = recordPromptLoads()
    server.use(http.get('/api/v1/prompts/available', () => HttpResponse.json([])))
    render(<ChatInput onSend={() => undefined} />)

    await waitFor(() => expect(loads).toEqual(['space-engineering']))
    await act(() => new Promise((resolve) => window.setTimeout(resolve, 20)))
    expect(field()).not.toHaveAttribute(TIP_TRIGGER_ATTRIBUTE)
  })

  it.each([
    ['the tip is seen', { seenTips: ['PROMPTS' as const] }],
    ['tips are switched off', { tipsEnabled: false }],
  ])('asks nothing when %s', async (_, user) => {
    const loads = recordPromptLoads()
    useAuthStore.setState({ user: { ...USER, ...user } })
    render(<ChatInput onSend={() => undefined} />)

    await act(() => new Promise((resolve) => window.setTimeout(resolve, 50)))
    expect(loads).toEqual([])
    expect(field()).not.toHaveAttribute(TIP_TRIGGER_ATTRIBUTE)
  })
})
