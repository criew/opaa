import { act, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import MessageList, { ANSWER_ARRIVED_ANNOUNCEMENT } from './MessageList'
import { AGENT_PROVISIONAL_ANSWER_LABEL, PROVISIONAL_ANSWER_LABEL } from './ProvisionalAnswer'
import type { ChatMessage, LiveAgentRun } from '../types/chat'

describe('MessageList', () => {
  it('renders empty state when no messages', () => {
    render(<MessageList messages={[]} isLoading={false} />)
    expect(screen.getByText('Womit kann ich Ihnen heute helfen?')).toBeInTheDocument()
  })

  // regression guard for #958: the empty-state heading follows the page's h1 directly, so it
  // must be a level-2 heading - anything deeper skips a level for screen-reader navigation.
  it('renders the empty-state heading as level 2', () => {
    render(<MessageList messages={[]} isLoading={false} />)
    expect(
      screen.getByRole('heading', { level: 2, name: 'Womit kann ich Ihnen heute helfen?' }),
    ).toBeInTheDocument()
  })

  it('shows the hint the application frame passes in below the greeting of an empty chat', () => {
    const { rerender } = render(
      <MessageList messages={[]} isLoading={false} emptyStateHint={<p>Neu hier?</p>} />,
    )
    expect(screen.getByText('Neu hier?')).toBeInTheDocument()

    rerender(
      <MessageList
        messages={[{ id: '1', role: 'user', content: 'Hallo', timestamp: new Date() }]}
        isLoading={false}
        emptyStateHint={<p>Neu hier?</p>}
      />,
    )
    expect(screen.queryByText('Neu hier?')).not.toBeInTheDocument()
  })

  it('renders messages', () => {
    const messages: ChatMessage[] = [
      { id: '1', role: 'user', content: 'Hello', timestamp: new Date() },
      { id: '2', role: 'assistant', content: 'Hi there', sources: [], timestamp: new Date() },
    ]
    render(<MessageList messages={messages} isLoading={false} />)
    expect(screen.getByText('Hello')).toBeInTheDocument()
    expect(screen.getByText('Hi there')).toBeInTheDocument()
  })

  it('holds back the context tips while an answer is being written', () => {
    const messages: ChatMessage[] = [
      { id: '1', role: 'user', content: 'Hello', timestamp: new Date() },
    ]
    const { rerender } = render(<MessageList messages={messages} isLoading={true} />)
    expect(screen.getByTestId('message-list')).toHaveAttribute('data-tips-wait')

    rerender(<MessageList messages={messages} isLoading={false} />)
    expect(screen.getByTestId('message-list')).not.toHaveAttribute('data-tips-wait')
  })

  it('shows loading indicator', () => {
    render(<MessageList messages={[]} isLoading={true} />)
    expect(screen.getByText('Denkt nach …')).toBeInTheDocument()
  })

  it('exposes the loading indicator as a polite status', () => {
    render(<MessageList messages={[]} isLoading={true} />)
    const indicator = screen.getAllByRole('status').find((r) => r.textContent?.includes('Denkt'))
    expect(indicator).toHaveAttribute('aria-live', 'polite')
  })

  it('announces an arrived answer in the live region and clears it again', () => {
    vi.useFakeTimers()
    try {
      const { rerender } = render(<MessageList messages={[]} isLoading={true} />)
      rerender(<MessageList messages={[]} isLoading={false} />)

      const regions = screen.getAllByRole('status')
      expect(regions.some((r) => r.textContent === ANSWER_ARRIVED_ANNOUNCEMENT)).toBe(true)

      act(() => {
        vi.advanceTimersByTime(1000)
      })
      expect(screen.queryByText(ANSWER_ARRIVED_ANNOUNCEMENT)).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not announce anything on first render without a pending answer', () => {
    render(<MessageList messages={[]} isLoading={false} />)
    expect(screen.queryByText(ANSWER_ARRIVED_ANNOUNCEMENT)).not.toBeInTheDocument()
  })

  // The live region (visuallyHidden -> position: absolute) sits at the end of the message
  // list. Without a positioned ancestor, its containing block is the initial containing block
  // (the viewport) rather than the scroll container, so its "static position" - which grows with
  // the message count - escapes the scroll container's clip and inflates
  // document.documentElement.scrollHeight, producing an outer page scrollbar (jsdom has no layout
  // engine, so this asserts the CSS containment itself rather than the resulting page height).
  it('establishes a positioning context so the live region cannot escape the scroll container', () => {
    const messages: ChatMessage[] = [
      { id: '1', role: 'user', content: 'Hello', timestamp: new Date() },
    ]
    render(<MessageList messages={messages} isLoading={false} />)
    const list = screen.getByTestId('message-list')
    expect(getComputedStyle(list).position).toBe('relative')
  })

  describe('jump to a search hit', () => {
    const history: ChatMessage[] = [
      { id: 'm1', role: 'user', content: 'Welche Frist gilt?', timestamp: new Date() },
      {
        id: 'm2',
        role: 'assistant',
        content: 'Die Frist beträgt einen Monat.',
        timestamp: new Date(),
      },
      { id: 'm3', role: 'user', content: 'Danke', timestamp: new Date() },
    ]

    function stubReducedMotion(reduce: boolean) {
      vi.stubGlobal(
        'matchMedia',
        vi.fn((query: string) => ({
          matches: reduce && query.includes('prefers-reduced-motion: reduce'),
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        })),
      )
    }

    afterEach(() => {
      vi.unstubAllGlobals()
      delete (Element.prototype as Partial<Element>).scrollIntoView
    })

    it('scrolls to the hit message, marks it and puts the focus on it', () => {
      const scrolled: Array<{ id: string | null; options: unknown }> = []
      Element.prototype.scrollIntoView = function (this: Element, options?: unknown) {
        scrolled.push({ id: this.getAttribute('data-message-id'), options })
      }
      stubReducedMotion(false)

      render(<MessageList messages={history} isLoading={false} targetMessageId="m2" />)

      const target = screen.getByRole('article', { name: 'Gefundene Nachricht: Antwort' })
      expect(target).toHaveTextContent('Die Frist beträgt einen Monat.')
      expect(target).toHaveFocus()
      expect(target).toHaveAttribute('data-highlighted', 'true')
      // The hit message is the last thing scrolled to - not the end of the list.
      expect(scrolled.at(-1)).toEqual({
        id: 'm2',
        options: { behavior: 'smooth', block: 'center' },
      })
    })

    it('jumps without a scroll animation when reduced motion is requested', () => {
      const scrolled: unknown[] = []
      Element.prototype.scrollIntoView = function (options?: unknown) {
        scrolled.push(options)
      }
      stubReducedMotion(true)

      render(<MessageList messages={history} isLoading={false} targetMessageId="m2" />)

      expect(scrolled.at(-1)).toEqual({ behavior: 'auto', block: 'center' })
    })

    it('ends the highlight once the focus leaves the message', () => {
      render(<MessageList messages={history} isLoading={false} targetMessageId="m1" />)
      const target = screen.getByRole('article', { name: 'Gefundene Nachricht: Frage' })
      expect(target).toHaveAttribute('data-highlighted', 'true')

      act(() => target.blur())

      expect(target).toHaveAttribute('data-highlighted', 'false')
    })

    it('opens the chat normally for an unknown message id', () => {
      render(<MessageList messages={history} isLoading={false} targetMessageId="does-not-exist" />)

      expect(screen.getByText('Danke')).toBeInTheDocument()
      expect(screen.queryByRole('article')).not.toBeInTheDocument()
      expect(document.body).toHaveFocus()
    })
  })

  describe('while the answer is streamed', () => {
    const question: ChatMessage = {
      id: '1',
      role: 'user',
      content: 'Wie lang ist die Frist?',
      timestamp: new Date(),
    }

    it('shows the provisional text marked as such, without the markers and without actions', () => {
      render(
        <MessageList
          messages={[question]}
          isLoading
          streamingAnswer={
            'Die Frist beträgt einen Monat. 【source: 3fa85f64-5717-4562-b3fc-2c963f66afa6#4 | merkblatt.pdf】 Sie beginnt 【source: 3fa8'
          }
        />,
      )

      const provisional = screen.getByTestId('provisional-answer')
      expect(provisional).toHaveAttribute('aria-busy', 'true')
      expect(provisional).toHaveTextContent('Die Frist beträgt einen Monat.')
      expect(provisional).toHaveTextContent('Sie beginnt')
      expect(provisional).not.toHaveTextContent('source')
      expect(screen.getByText(PROVISIONAL_ANSWER_LABEL).closest('[role="status"]')).not.toBeNull()
      expect(screen.queryByText('Denkt nach …')).not.toBeInTheDocument()
      expect(within(provisional).queryByRole('button')).toBeNull()
    })

    // The announcement must not read the answer word by word: the growing text is outside every
    // live region.
    it('keeps the growing text out of every live region', () => {
      render(<MessageList messages={[question]} isLoading streamingAnswer="Die Frist beträgt" />)

      const text = screen.getByText('Die Frist beträgt')
      expect(text.closest('[aria-live], [role="status"], [role="log"], [role="alert"]')).toBeNull()
    })

    it('changes the text of the same status when the first part arrives', () => {
      const { rerender } = render(
        <MessageList messages={[question]} isLoading streamingAnswer={null} />,
      )
      const status = screen.getByText('Denkt nach …').closest('[role="status"]')

      rerender(<MessageList messages={[question]} isLoading streamingAnswer="Die Frist" />)

      expect(screen.getByText(PROVISIONAL_ANSWER_LABEL).closest('[role="status"]')).toBe(status)
    })

    it('shows the thinking indicator until the first part arrives', () => {
      render(<MessageList messages={[question]} isLoading streamingAnswer={null} />)

      expect(screen.getByText('Denkt nach …')).toBeInTheDocument()
      expect(screen.queryByTestId('provisional-answer')).not.toBeInTheDocument()
    })
  })

  describe('while an agent works', () => {
    const question: ChatMessage = {
      id: '1',
      role: 'user',
      content: 'Was regelt die Dienstvereinbarung?',
      timestamp: new Date(),
    }
    const running: LiveAgentRun = {
      steps: [
        { index: 0, tool: 'search_knowledge', detail: 'Rufbereitschaft', hits: 4, status: 'DONE' },
        { index: 1, tool: 'search_knowledge', detail: 'Dienstvereinbarung' },
      ],
      limitReached: false,
      ended: false,
    }

    it('names the running step in the one status and lists the steps outside any live region', () => {
      render(<MessageList messages={[question]} isLoading streamingRun={running} />)

      const status = screen
        .getByText('Sucht nach „Dienstvereinbarung“ …')
        .closest('[role="status"]')
      expect(status).not.toBeNull()
      expect(screen.getAllByRole('progressbar', { hidden: true })).toHaveLength(1)
      const list = screen.getByRole('list', { name: 'Schritte' })
      expect(
        within(list)
          .getAllByRole('listitem')
          .map((item) => item.textContent),
      ).toEqual(['Suche: Rufbereitschaft · 4 Treffer', 'Suche: Dienstvereinbarung · Läuft'])
      expect(list.closest('[aria-live], [role="status"]')).toBeNull()
      expect(screen.queryByText(/search_knowledge/)).not.toBeInTheDocument()
    })

    it('keeps the last step in the status between two steps, so each is announced once', () => {
      const between: LiveAgentRun = {
        steps: [{ ...running.steps[0] }],
        limitReached: false,
        ended: false,
      }
      render(<MessageList messages={[question]} isLoading streamingRun={between} />)

      expect(screen.getByText('Sucht nach „Rufbereitschaft“ …')).toBeInTheDocument()
      expect(screen.queryByText('Denkt nach …')).not.toBeInTheDocument()
    })

    it('names a long sub-question shortened on one line', () => {
      const long = 'Wie regelt die Dienstvereinbarung '.repeat(5).trim()
      render(
        <MessageList
          messages={[question]}
          isLoading
          streamingRun={{
            steps: [{ index: 0, tool: 'search_knowledge', detail: long }],
            limitReached: false,
            ended: false,
          }}
        />,
      )

      const status = screen.getByText(/^Sucht nach/)
      expect(status.textContent!.length).toBeLessThanOrEqual('Sucht nach „“ …'.length + 60)
      expect(status.textContent).toContain('…“')
      expect(status.className).toMatch(/noWrap/)
    })

    it('names a reached limit, then shows the steps where the kept answer will show them', () => {
      const atLimit: LiveAgentRun = {
        runId: '00000000-0000-4000-8000-000000000001',
        steps: [{ ...running.steps[0] }],
        limitReached: true,
        ended: false,
      }
      const { rerender } = render(
        <MessageList messages={[question]} isLoading streamingRun={atLimit} />,
      )
      const status = screen.getByText(/Grenze erreicht/).closest('[role="status"]')

      rerender(
        <MessageList
          messages={[question]}
          isLoading
          streamingRun={{ ...atLimit, ended: true, endState: 'LIMIT_CALLS' }}
          streamingAnswer="Die Dienstvereinbarung regelt die Rufbereitschaft."
        />,
      )

      expect(screen.getByText(AGENT_PROVISIONAL_ANSWER_LABEL).closest('[role="status"]')).toBe(
        status,
      )
      expect(AGENT_PROVISIONAL_ANSWER_LABEL).toBe('Belege werden geprüft … Vorläufig.')
      expect(screen.queryByRole('list', { name: 'Schritte' })).not.toBeInTheDocument()
      const provisional = screen.getByTestId('provisional-answer')
      const text = within(provisional).getByText(
        'Die Dienstvereinbarung regelt die Rufbereitschaft.',
      )
      const steps = within(provisional).getByRole('button', { name: /1 Schritt/ })
      expect(steps).toHaveAttribute('aria-expanded', 'false')
      expect(text.compareDocumentPosition(steps) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(within(provisional).getByText('nicht geprüft')).toBeInTheDocument()
      expect(within(provisional).queryByRole('button', { name: /Kopieren/ })).toBeNull()
    })

    it('shows the agent step in the chat status line, the same as an ordinary answer', () => {
      render(<MessageList messages={[question]} isLoading streamingRun={running} />)

      expect(screen.getByTestId('chat-status-line')).toHaveTextContent(
        'Sucht nach „Dienstvereinbarung“ …',
      )
    })

    it('names the provisional evidence once, in the status line only (#3743)', () => {
      render(
        <MessageList
          messages={[question]}
          isLoading
          streamingRun={{ ...running, ended: true }}
          streamingAnswer="Die Dienstvereinbarung regelt die Rufbereitschaft."
        />,
      )

      const hints = screen.getAllByText(/Vorläufig|Belege noch nicht geprüft/)
      expect(hints).toHaveLength(1)
      expect(within(screen.getByTestId('chat-status-line')).getByText(/Vorläufig/)).toBe(hints[0])
    })

    it('shows no steps once the answer is complete', () => {
      render(<MessageList messages={[question]} isLoading={false} streamingRun={running} />)

      expect(screen.queryByRole('list', { name: 'Schritte' })).not.toBeInTheDocument()
    })
  })
})
