import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import Box from '@mui/material/Box'
import { ThemeProvider } from '@mui/material/styles'
import { afterEach, describe, expect, it } from 'vitest'
import { OPAA_BRANDING, useBrandingStore } from '@/shared/branding/brandingStore'
import { createAppTheme } from '@/shared/theme/theme'
import { darkRoles, lightRoles } from '@/shared/theme/tokens'
import type { ChatMessageResponse } from '@/shared/api/types'
import { toChatMessage } from '../stores/chatDetail'
import ChatInput from './ChatInput'
import MessageBubble from './MessageBubble'
import MessageList from './MessageList'

function setNotice(aiNotice: string) {
  useBrandingStore.setState({ branding: { ...OPAA_BRANDING, aiNotice } })
}

describe('AI notice and answer mark', () => {
  afterEach(() => {
    useBrandingStore.setState({ branding: OPAA_BRANDING })
  })

  it('shows the branding notice in the empty chat before the first question', () => {
    render(<MessageList messages={[]} isLoading={false} />)

    const notice = screen.getByRole('note', { name: 'Hinweis zur KI-Nutzung' })
    expect(notice).toHaveTextContent(OPAA_BRANDING.aiNotice)
  })

  it.each(['light', 'dark'] as const)(
    'sets the empty chat’s notice as a filled info box with an info icon, not a second robot (%s)',
    (scheme) => {
      const roles = scheme === 'light' ? lightRoles : darkRoles
      render(
        <ThemeProvider theme={createAppTheme(scheme)}>
          <Box component="span" sx={{ bgcolor: roles.bg3 }}>
            Bezug
          </Box>
          <MessageList messages={[]} isLoading={false} />
        </ThemeProvider>,
      )

      const notice = screen.getByRole('note', { name: 'Hinweis zur KI-Nutzung' })
      expect(within(notice).getByTestId('InfoOutlinedIcon')).toBeInTheDocument()
      expect(within(notice).queryByTestId('SmartToyOutlinedIcon')).not.toBeInTheDocument()
      // The big robot of the empty chat stays above the heading.
      expect(screen.getAllByTestId('SmartToyIcon')).toHaveLength(1)
      const style = getComputedStyle(notice)
      expect(style.backgroundColor).toBe(
        getComputedStyle(screen.getByText('Bezug')).backgroundColor,
      )
      expect(style.borderLeftStyle === '' || style.borderLeftStyle === 'none').toBe(true)
    },
  )

  it('shows a changed notice text from the branding', () => {
    setNotice('Dieser Assistent nutzt KI; bitte prüfen Sie jede Antwort.')

    render(<MessageList messages={[]} isLoading={false} />)

    expect(screen.getByRole('note', { name: 'Hinweis zur KI-Nutzung' })).toHaveTextContent(
      'Dieser Assistent nutzt KI; bitte prüfen Sie jede Antwort.',
    )
  })

  it('keeps the notice permanently under the input', () => {
    setNotice('Dieser Assistent nutzt KI; bitte prüfen Sie jede Antwort.')

    render(
      <MemoryRouter>
        <ChatInput onSend={() => {}} />
      </MemoryRouter>,
    )

    expect(screen.getByRole('note', { name: 'Hinweis zur KI-Nutzung' })).toHaveTextContent(
      'Dieser Assistent nutzt KI; bitte prüfen Sie jede Antwort.',
    )
  })

  it('marks every answer, and only answers, with an accessible name', () => {
    const { rerender } = render(
      <MessageBubble
        message={{ id: '1', role: 'assistant', content: 'Antwort', timestamp: new Date() }}
      />,
    )
    const mark = screen.getByRole('note', { name: 'Diese Antwort wurde von einer KI erzeugt' })
    expect(mark).toHaveTextContent('KI-erzeugt')

    rerender(
      <MessageBubble
        message={{ id: '2', role: 'user', content: 'Frage', timestamp: new Date() }}
      />,
    )
    expect(screen.queryByTestId('ai-answer-mark')).not.toBeInTheDocument()
  })

  it('marks older answers loaded from a stored chat, read from the API label', () => {
    const stored: ChatMessageResponse[] = [
      {
        id: '1',
        chatId: 'c',
        role: 'USER',
        content: 'Frage',
        generatedByAi: false,
        createdAt: '2026-03-05T09:00:00Z',
      },
      {
        id: '2',
        chatId: 'c',
        role: 'ASSISTANT',
        content: 'Alte Antwort',
        generatedByAi: true,
        createdAt: '2026-03-05T09:00:05Z',
      },
    ]

    render(<MessageList messages={stored.map(toChatMessage)} isLoading={false} />)

    expect(screen.getAllByTestId('ai-answer-mark')).toHaveLength(1)
  })

  it('keeps the mark when the label is missing and drops it when the API says false', () => {
    const base = { id: '1', role: 'assistant' as const, content: 'Antwort', timestamp: new Date() }
    const { rerender } = render(<MessageBubble message={base} />)
    expect(screen.getByTestId('ai-answer-mark')).toBeInTheDocument()

    rerender(<MessageBubble message={{ ...base, generatedByAi: false }} />)
    expect(screen.queryByTestId('ai-answer-mark')).not.toBeInTheDocument()
  })
})
