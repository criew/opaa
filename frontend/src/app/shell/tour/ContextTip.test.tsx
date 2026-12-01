import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useNavigate } from 'react-router'
import { server } from '@/test/server'
import { renderWithProviders, setMockAuthState } from '@/test/test-utils'
import { useAuthStore } from '@/shared/session/authStore'
import type { AuthUser } from '@/shared/session/types'
import {
  TOUR_ANCHOR_ATTRIBUTE,
  TIP_TRIGGER_ATTRIBUTE,
  tipTrigger,
  tipsWait,
  tourAnchor,
} from '@/shared/ui/a11y/tourAnchor'
import ContextTip from './ContextTip'
import { useQuickTourStore } from './quickTourStore'

const USER: AuthUser = {
  id: 'user-1',
  email: 'e.muster@stadt.example',
  displayName: 'E. Muster',
  systemRole: 'USER',
  quickTourHintDone: true,
  tipsEnabled: true,
  seenTips: [],
}

function signIn(user: Partial<AuthUser> = {}, quickTour = true) {
  setMockAuthState({ features: { quickTour } })
  useAuthStore.setState({ user: { ...USER, ...user } })
}

interface PageProps {
  citation?: boolean
  unread?: boolean
  busy?: boolean
  /** The chat field of a space: with prompts on offer it carries the trigger of the prompts tip. */
  prompts?: 'none' | 'field' | 'offered'
  onCitation?: () => void
}

/** Leaves the page like a click in the rail, without touching an anchor. */
function GoTo({ to }: { to: string }) {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => void navigate(to)}>
      Weiter
    </button>
  )
}

/** The anchors of the real shell and chat the tips point at. */
function Page({
  citation = true,
  unread = false,
  busy = false,
  prompts = 'none',
  onCitation,
}: PageProps) {
  return (
    <>
      <a href="/catalog" {...tourAnchor('catalog')}>
        Katalog
      </a>
      <a href="/admin/users" {...tourAnchor('admin')}>
        Admin
      </a>
      <span {...tourAnchor('notifications')}>
        <button type="button" {...(unread ? tipTrigger('unread-notifications') : {})}>
          Benachrichtigungen
        </button>
      </span>
      <div {...(busy ? tipsWait() : {})}>
        {citation && (
          <button type="button" onClick={onCitation} {...tourAnchor('citation')}>
            1
          </button>
        )}
      </div>
      <textarea aria-label="Nachricht eingeben" />
      <input type="search" aria-label="Suchen" />
      {prompts !== 'none' && (
        <div
          {...tourAnchor('prompts')}
          {...(prompts === 'offered' ? tipTrigger('space-prompts') : {})}
        >
          Frage
        </div>
      )}
      <GoTo to="/chat/1" />
      <ContextTip />
    </>
  )
}

/** Every request the page sends, as "METHOD path body". */
function recordRequests(): string[] {
  const seen: string[] = []
  server.events.on('request:start', async ({ request }) => {
    const body = request.method === 'GET' ? '' : await request.clone().text()
    seen.push(`${request.method} ${new URL(request.url).pathname} ${body}`.trim())
  })
  return seen
}

const tip = (name: string) => screen.queryByRole('dialog', { name })

describe('context tips', () => {
  const originalRects = HTMLElement.prototype.getClientRects
  const originalBox = HTMLElement.prototype.getBoundingClientRect

  beforeEach(() => {
    useQuickTourStore.getState().reset()
    // jsdom lays nothing out; the anchors and triggers of the page count as on screen.
    HTMLElement.prototype.getClientRects = function (this: HTMLElement) {
      return (this.hasAttribute(TOUR_ANCHOR_ATTRIBUTE) || this.hasAttribute(TIP_TRIGGER_ATTRIBUTE)
        ? [new DOMRect(100, 100, 20, 20)]
        : []) as unknown as DOMRectList
    }
    HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
      return this.hasAttribute(TOUR_ANCHOR_ATTRIBUTE)
        ? new DOMRect(100, 100, 20, 20)
        : new DOMRect(0, 0, 0, 0)
    }
  })

  afterEach(() => {
    HTMLElement.prototype.getClientRects = originalRects
    HTMLElement.prototype.getBoundingClientRect = originalBox
    server.events.removeAllListeners()
  })

  it('rings the footnote mark of an answer with "Belege prüfen", without taking the focus', async () => {
    signIn()
    renderWithProviders(<Page />, { withRouter: true, initialRoute: '/spaces/s-1/chats/c-1' })

    const card = await screen.findByRole('dialog', { name: 'Belege prüfen' })
    expect(card).toHaveAttribute('aria-modal', 'false')
    expect(card).toHaveAccessibleDescription(/Die kleinen Zahlen zeigen, woher eine Aussage stammt/)
    expect(screen.getByTestId('context-tip-ring')).toBeInTheDocument()
    expect(card).not.toContainElement(document.activeElement as HTMLElement)
    expect(screen.getByRole('status')).toHaveTextContent('Tipp: Belege prüfen.')
  })

  it('"Verstanden" marks the tip seen for good', async () => {
    const user = userEvent.setup()
    const requests = recordRequests()
    signIn()
    renderWithProviders(<Page />, { withRouter: true })

    await user.click(await screen.findByRole('button', { name: 'Verstanden' }))

    await waitFor(() => expect(tip('Belege prüfen')).not.toBeInTheDocument())
    await waitFor(() =>
      expect(requests).toEqual(['PUT /api/v1/me/tips/seen {"tip":"CHECK_SOURCES"}']),
    )
    expect(useAuthStore.getState().user?.seenTips).toEqual(['CHECK_SOURCES'])
  })

  it('leaves the element clickable, and a click on it settles the tip as well', async () => {
    const user = userEvent.setup()
    const requests = recordRequests()
    const onCitation = vi.fn()
    signIn()
    renderWithProviders(<Page onCitation={onCitation} />, { withRouter: true })
    await screen.findByRole('dialog', { name: 'Belege prüfen' })

    await user.click(screen.getByRole('button', { name: '1' }))

    expect(onCitation).toHaveBeenCalledOnce()
    await waitFor(() => expect(tip('Belege prüfen')).not.toBeInTheDocument())
    await waitFor(() =>
      expect(requests).toEqual(['PUT /api/v1/me/tips/seen {"tip":"CHECK_SOURCES"}']),
    )
  })

  it('"Keine Tipps mehr" switches the tips off', async () => {
    const user = userEvent.setup()
    const requests = recordRequests()
    signIn()
    renderWithProviders(<Page />, { withRouter: true })

    await user.click(await screen.findByRole('button', { name: 'Keine Tipps mehr' }))

    await waitFor(() => expect(tip('Belege prüfen')).not.toBeInTheDocument())
    await waitFor(() => expect(requests).toEqual(['PUT /api/v1/me/tips {"enabled":false}']))
    expect(useAuthStore.getState().user?.tipsEnabled).toBe(false)
  })

  it('shows one tip at a time, the next one after the first is settled', async () => {
    const user = userEvent.setup()
    signIn()
    renderWithProviders(<Page unread />, { withRouter: true })

    await screen.findByRole('dialog', { name: 'Belege prüfen' })
    expect(tip('Neue Benachrichtigung')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Verstanden' }))

    await waitFor(() =>
      expect(screen.getByRole('dialog', { name: 'Neue Benachrichtigung' })).toBeVisible(),
    )
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
  })

  it('waits while an answer is being written and while the person types', async () => {
    const user = userEvent.setup()
    signIn()
    const { rerender } = renderWithProviders(<Page busy />, { withRouter: true })
    await act(() => new Promise((resolve) => window.setTimeout(resolve, 50)))
    expect(tip('Belege prüfen')).not.toBeInTheDocument()

    rerender(<Page />)
    await screen.findByRole('dialog', { name: 'Belege prüfen' })

    await user.type(screen.getByRole('textbox', { name: 'Nachricht eingeben' }), 'Wie')
    await waitFor(() => expect(tip('Belege prüfen')).not.toBeInTheDocument())
  })

  it.each([
    ['the tip is seen', { seenTips: ['CHECK_SOURCES' as const] }, true],
    ['the person switched tips off', { tipsEnabled: false }, true],
    ['the backend knows no tips', { tipsEnabled: undefined, seenTips: undefined }, true],
    ['the quick tour is switched off', {}, false],
  ])('stays away when %s', async (_, user, quickTour) => {
    signIn(user, quickTour)
    renderWithProviders(<Page />, { withRouter: true })
    await act(() => new Promise((resolve) => window.setTimeout(resolve, 50)))

    expect(tip('Belege prüfen')).not.toBeInTheDocument()
  })

  it('stays away while the quick tour is open', async () => {
    signIn()
    useQuickTourStore.getState().start()
    renderWithProviders(<Page />, { withRouter: true })
    await act(() => new Promise((resolve) => window.setTimeout(resolve, 50)))

    expect(tip('Belege prüfen')).not.toBeInTheDocument()
  })

  it('explains the catalog on its first visit', async () => {
    signIn()
    renderWithProviders(<Page citation={false} />, { withRouter: true, initialRoute: '/catalog' })

    await waitFor(() =>
      expect(screen.getByRole('dialog', { name: 'Wissen im Katalog' })).toBeVisible(),
    )
  })

  it('explains the administration only to the system administration', async () => {
    signIn({ systemRole: 'SYSTEM_ADMIN' })
    const { unmount } = renderWithProviders(<Page citation={false} />, {
      withRouter: true,
      initialRoute: '/admin/users',
    })
    await waitFor(() =>
      expect(screen.getByRole('dialog', { name: 'Systemverwaltung' })).toBeVisible(),
    )
    unmount()

    signIn({ systemRole: 'USER' })
    renderWithProviders(<Page citation={false} />, {
      withRouter: true,
      initialRoute: '/admin/users',
    })
    await act(() => new Promise((resolve) => window.setTimeout(resolve, 50)))
    expect(tip('Systemverwaltung')).not.toBeInTheDocument()
  })

  it('waits while the person types into a search field', async () => {
    const user = userEvent.setup()
    signIn()
    renderWithProviders(<Page />, { withRouter: true })
    await screen.findByRole('dialog', { name: 'Belege prüfen' })

    await user.type(screen.getByRole('searchbox', { name: 'Suchen' }), 'Bau')
    await waitFor(() => expect(tip('Belege prüfen')).not.toBeInTheDocument())
  })

  it('names the prompts only where the space offers some', async () => {
    signIn()
    const { rerender } = renderWithProviders(<Page citation={false} prompts="field" />, {
      withRouter: true,
      initialRoute: '/chat/1',
    })
    await act(() => new Promise((resolve) => window.setTimeout(resolve, 50)))
    expect(tip('Fertige Prompts nutzen')).not.toBeInTheDocument()

    rerender(<Page citation={false} prompts="offered" />)
    await screen.findByRole('dialog', { name: 'Fertige Prompts nutzen' })
  })

  it('takes a tip away when the page it belongs to is left', async () => {
    const user = userEvent.setup()
    signIn()
    renderWithProviders(<Page citation={false} />, { withRouter: true, initialRoute: '/catalog' })
    await screen.findByRole('dialog', { name: 'Wissen im Katalog' })

    await user.click(screen.getByRole('button', { name: 'Weiter' }))

    await waitFor(() => expect(tip('Wissen im Katalog')).not.toBeInTheDocument())
    expect(useAuthStore.getState().user?.seenTips).toEqual([])
  })
})
