import { useEffect } from 'react'
import TextField from '@mui/material/TextField'
import ViewDialog from '@/shared/ui/dialog/ViewDialog'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '@/test/server'
import { renderWithProviders, setMockAuthState } from '@/test/test-utils'
import { useAuthStore } from '@/shared/session/authStore'
import type { AuthUser } from '@/shared/session/types'
import { TOUR_ANCHOR_ATTRIBUTE, tourAnchor, type TourAnchorName } from '@/shared/ui/a11y/tourAnchor'
import QuickTour from './QuickTour'
import QuickTourHint from './QuickTourHint'
import { useQuickTourStore } from './quickTourStore'

function matchMediaFor(isWide: boolean) {
  return (query: string): MediaQueryList => ({
    // MUI asks for (min-width: 900px) for md and up, and for reduced motion.
    matches: query.includes('min-width') ? isWide : false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })
}

/**
 * A page behind the tour that focuses its own field in the very commit in which the tour renders
 * anew - like the chat arriving after a route change. Rendered before the tour, so its effect runs
 * between the cleanup and the new subscription of the effects inside the tour.
 */
function FieldGrabber() {
  const paged = useQuickTourStore((s) => s.paged)
  useEffect(() => {
    if (paged) {
      document
        .querySelector<HTMLTextAreaElement>('textarea[aria-label="Nachricht eingeben"]')
        ?.focus()
    }
  }, [paged])
  return null
}

/** The anchors of the real shell and chat, with the question field the tour returns to. */
function Page({ grabFocus = false }: { grabFocus?: boolean }) {
  return (
    <>
      {grabFocus && <FieldGrabber />}
      <button type="button" {...tourAnchor('menu')}>
        Menü öffnen
      </button>
      <nav aria-label="Spaces" {...tourAnchor('spaces')} />
      <a href="/catalog" {...tourAnchor('catalog')}>
        Katalog
      </a>
      <a href="/admin/users" {...tourAnchor('admin')}>
        Admin
      </a>
      <nav aria-label="Chats" {...tourAnchor('chats')} />
      <button type="button" {...tourAnchor('notifications')}>
        Benachrichtigungen
      </button>
      <span {...tourAnchor('space-knowledge')}>@Space-Wissen</span>
      <div {...tourAnchor('chat-input')}>
        <textarea aria-label="Nachricht eingeben" />
      </div>
      <button type="button" {...tourAnchor('attach')}>
        Dateien anhängen
      </button>
      <QuickTourHint />
      <QuickTour />
    </>
  )
}

const USER: AuthUser = {
  id: 'user-1',
  email: 'e.muster@stadt.example',
  displayName: 'E. Muster',
  systemRole: 'USER',
}

function signIn(user: Partial<AuthUser>, quickTour = true) {
  setMockAuthState({ features: { quickTour } })
  useAuthStore.setState({ user: { ...USER, ...user } })
}

/** Every request the page sends, as "METHOD path". */
function recordRequests(): string[] {
  const seen: string[] = []
  server.events.on('request:start', ({ request }) => {
    seen.push(`${request.method} ${new URL(request.url).pathname}`)
  })
  return seen
}

const HINT_TEXT =
  'Drei kurze Schritte zeigen, wo Sie arbeiten, wie Sie fragen und wo Ihre Chats stehen. Den Rest erklärt opaa, wenn Sie es brauchen.'

const input = () => screen.getByRole('textbox', { name: 'Nachricht eingeben', hidden: true })

describe('quick tour', () => {
  const originalMatchMedia = window.matchMedia

  beforeEach(() => {
    window.matchMedia = matchMediaFor(true)
    useQuickTourStore.getState().reset()
  })

  afterEach(() => {
    window.matchMedia = originalMatchMedia
    server.events.removeAllListeners()
  })

  describe('the hint "Neu hier?"', () => {
    it('shows when the server says explicitly "not done" and the feature is on', () => {
      signIn({ quickTourHintDone: false })
      renderWithProviders(<Page />)

      const hint = screen.getByRole('dialog', { name: 'Neu hier?' })
      expect(hint).toHaveTextContent(HINT_TEXT)
      expect(within(hint).getByRole('button', { name: 'Rundgang starten' })).toBeInTheDocument()
      expect(within(hint).getByRole('button', { name: 'Nicht jetzt' })).toBeInTheDocument()
      // Only the invitation opens on its own, never the tour.
      expect(screen.queryByRole('dialog', { name: 'Ihr Arbeitsbereich' })).not.toBeInTheDocument()
    })

    it('lies modally over the page with the focus on "Rundgang starten"', async () => {
      signIn({ quickTourHintDone: false })
      renderWithProviders(<Page />)

      const hint = screen.getByRole('dialog', { name: 'Neu hier?' })
      expect(hint).toHaveAttribute('aria-modal', 'true')
      expect(hint).toHaveAccessibleDescription(HINT_TEXT)
      await waitFor(() =>
        expect(within(hint).getByRole('button', { name: 'Rundgang starten' })).toHaveFocus(),
      )
    })

    it('stays open on a click beside it and sets nothing', async () => {
      const user = userEvent.setup()
      const requests = recordRequests()
      signIn({ quickTourHintDone: false })
      renderWithProviders(<Page />)

      const backdrop = document.querySelector<HTMLElement>('.MuiBackdrop-root')
      expect(backdrop).not.toBeNull()
      await user.click(backdrop as HTMLElement)

      expect(screen.getByRole('dialog', { name: 'Neu hier?' })).toBeInTheDocument()
      expect(requests).toEqual([])
    })

    it('answers like "Nicht jetzt" on Escape', async () => {
      const user = userEvent.setup()
      const requests = recordRequests()
      signIn({ quickTourHintDone: false })
      renderWithProviders(<Page />)
      await screen.findByRole('dialog', { name: 'Neu hier?' })

      await user.keyboard('{Escape}')

      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Neu hier?' })).not.toBeInTheDocument(),
      )
      await waitFor(() => expect(input()).toHaveFocus())
      await waitFor(() => expect(requests).toEqual(['PUT /api/v1/me/quick-tour-hint']))
      expect(screen.queryByRole('dialog', { name: 'Ihr Arbeitsbereich' })).not.toBeInTheDocument()
    })

    it.each([
      ['the marker is set', { quickTourHintDone: true }, true],
      ['the field is missing (older backend)', {}, true],
      ['the feature is switched off', { quickTourHintDone: false }, false],
    ])('stays away when %s', (_, user, quickTour) => {
      signIn(user, quickTour)
      renderWithProviders(<Page />)

      expect(screen.queryByRole('dialog', { name: 'Neu hier?' })).not.toBeInTheDocument()
    })

    it('announces three steps for every width and role', () => {
      signIn({ quickTourHintDone: false, systemRole: 'SYSTEM_ADMIN' })
      const { unmount } = renderWithProviders(<Page />)
      expect(screen.getByRole('dialog', { name: 'Neu hier?' })).toHaveTextContent(HINT_TEXT)
      unmount()

      window.matchMedia = matchMediaFor(false)
      signIn({ quickTourHintDone: false })
      renderWithProviders(<Page />)
      expect(screen.getByRole('dialog', { name: 'Neu hier?' })).toHaveTextContent(HINT_TEXT)
    })

    it('"Nicht jetzt" sets the marker, closes the hint and puts the focus into the input', async () => {
      const user = userEvent.setup()
      const requests = recordRequests()
      signIn({ quickTourHintDone: false })
      renderWithProviders(<Page />)

      await user.click(screen.getByRole('button', { name: 'Nicht jetzt' }))

      expect(screen.queryByRole('dialog', { name: 'Neu hier?' })).not.toBeInTheDocument()
      await waitFor(() => expect(input()).toHaveFocus())
      await waitFor(() => expect(requests).toEqual(['PUT /api/v1/me/quick-tour-hint']))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('"Rundgang starten" sets the marker and opens the tour on "Weiter"', async () => {
      const user = userEvent.setup()
      const requests = recordRequests()
      signIn({ quickTourHintDone: false })
      renderWithProviders(<Page />)

      await user.click(screen.getByRole('button', { name: 'Rundgang starten' }))

      const dialog = await screen.findByRole('dialog', { name: 'Ihr Arbeitsbereich' })
      expect(dialog).toHaveAccessibleDescription(
        'Im privaten Bereich arbeiten nur Sie. Ein Space ist der Arbeitsraum Ihres Teams mit seinen Dokumenten und Prompts. Wählen Sie hier, wo Sie fragen.',
      )
      await waitFor(() =>
        expect(within(dialog).getByRole('button', { name: 'Weiter' })).toHaveFocus(),
      )
      expect(screen.queryByRole('dialog', { name: 'Neu hier?' })).not.toBeInTheDocument()
      await waitFor(() => expect(requests).toEqual(['PUT /api/v1/me/quick-tour-hint']))
    })

    it('closes silently when setting the marker fails', async () => {
      server.use(
        http.put('/api/v1/me/quick-tour-hint', () =>
          HttpResponse.json({ error: 'kaputt' }, { status: 500 }),
        ),
      )
      const user = userEvent.setup()
      signIn({ quickTourHintDone: false })
      renderWithProviders(<Page />)

      await user.click(screen.getByRole('button', { name: 'Nicht jetzt' }))

      expect(screen.queryByRole('dialog', { name: 'Neu hier?' })).not.toBeInTheDocument()
      await waitFor(() => expect(input()).toHaveFocus())
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(screen.queryByText(/kaputt|Fehler/)).not.toBeInTheDocument()
    })
  })

  describe('the tour', () => {
    async function openTour(grabFocus = false) {
      signIn({ quickTourHintDone: true })
      const user = userEvent.setup()
      renderWithProviders(<Page grabFocus={grabFocus} />)
      useQuickTourStore.getState().start()
      const dialog = await screen.findByRole('dialog', { name: 'Ihr Arbeitsbereich' })
      await waitFor(() =>
        expect(within(dialog).getByRole('button', { name: 'Weiter' })).toHaveFocus(),
      )
      return { user, dialog }
    }

    it('pages with the arrow keys and announces every change politely', async () => {
      const { user } = await openTour()
      // The opening is read out as the dialog's name and description, not a second time.
      expect(screen.getByRole('status')).toBeEmptyDOMElement()

      await user.keyboard('{ArrowRight}')
      expect(screen.getByRole('dialog', { name: 'Fragen stellen' })).toBeInTheDocument()
      expect(screen.getByText('2 von 3')).toBeInTheDocument()
      expect(screen.getByRole('status')).toHaveTextContent(
        'Schritt 2 von 3: Fragen stellen. Fragen Sie hier, so wie Sie einen Menschen fragen würden.',
      )

      await user.keyboard('{ArrowLeft}')
      expect(screen.getByRole('dialog', { name: 'Ihr Arbeitsbereich' })).toBeInTheDocument()
    })

    it('rings the question field and "@Space-Wissen" in one cutout on "Fragen stellen"', async () => {
      const boxes: Partial<Record<TourAnchorName, DOMRect>> = {
        spaces: new DOMRect(80, 40, 240, 120),
        'space-knowledge': new DOMRect(330, 500, 130, 28),
        'chat-input': new DOMRect(340, 540, 560, 56),
      }
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        const name = this.getAttribute(TOUR_ANCHOR_ATTRIBUTE) as TourAnchorName | null
        return (name && boxes[name]) || new DOMRect(0, 0, 0, 0)
      })
      try {
        const { user } = await openTour()
        await user.keyboard('{ArrowRight}')
        expect(screen.getByRole('dialog', { name: 'Fragen stellen' })).toBeVisible()

        // From the chip's top to the field's bottom, 6 px of padding on every side.
        await waitFor(() => {
          const style = getComputedStyle(screen.getByTestId('quick-tour-cutout'))
          expect(style.transform).toBe('translate(324px, 494px)')
          expect(style.width).toBe('582px')
          expect(style.height).toBe('108px')
        })
      } finally {
        vi.restoreAllMocks()
      }
    })

    it('names the paper clip at the question field only while it is on screen', async () => {
      const original = HTMLElement.prototype.getClientRects
      // jsdom lays nothing out; here only the attach button counts as on screen.
      HTMLElement.prototype.getClientRects = function (this: HTMLElement) {
        return (this.getAttribute(TOUR_ANCHOR_ATTRIBUTE) === 'attach'
          ? [new DOMRect(0, 0, 10, 10)]
          : []) as unknown as DOMRectList
      }
      try {
        const { user } = await openTour()
        await user.keyboard('{ArrowRight}')
        const dialog = screen.getByRole('dialog', { name: 'Fragen stellen' })
        await waitFor(() =>
          expect(dialog).toHaveTextContent('Mit der Büroklammer geben Sie eine eigene Datei mit.'),
        )
        expect(dialog).not.toHaveTextContent('Mikrofon')
      } finally {
        HTMLElement.prototype.getClientRects = original
      }
    })

    it('does not end the last station on →, only on "Fertig" - and then the input has the focus', async () => {
      const { user } = await openTour()
      for (let i = 0; i < 2; i++) await user.keyboard('{ArrowRight}')
      const last = screen.getByRole('dialog', { name: 'Ihre Chats' })
      expect(last).toHaveAccessibleDescription(
        'Mit dem Plus beginnen Sie ein neues Thema, darunter finden Sie frühere Chats wieder; die Lupe durchsucht alle. Ihre Chats sieht niemand außer Ihnen. Rundgang und Tipps finden Sie jederzeit unter Profil → Einstellungen.',
      )

      await user.keyboard('{ArrowRight}')
      expect(screen.getByRole('dialog', { name: 'Ihre Chats' })).toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: 'Fertig' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      await waitFor(() => expect(input()).toHaveFocus())
    })

    it('takes the focus back when the page behind focuses its own field', async () => {
      const { user, dialog } = await openTour()

      act(() => input().focus())

      await waitFor(() =>
        expect(within(dialog).getByRole('button', { name: 'Weiter' })).toHaveFocus(),
      )
      await user.keyboard('abc')
      expect(input()).toHaveValue('')
      await user.keyboard('{ArrowRight}')
      expect(screen.getByRole('dialog', { name: 'Fragen stellen' })).toBeInTheDocument()
    })

    it('takes the focus back from a field the page focuses while the tour renders anew', async () => {
      const { user, dialog } = await openTour(true)

      // Same station, new render of the tour - the page grabs the focus in that commit.
      act(() => useQuickTourStore.getState().goTo(0))

      await waitFor(() =>
        expect(within(dialog).getByRole('button', { name: 'Weiter' })).toHaveFocus(),
      )
      await user.keyboard('abc')
      expect(input()).toHaveValue('')
    })

    it('ends on Escape with the focus in the input', async () => {
      const { user } = await openTour()
      await user.keyboard('{Escape}')

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      await waitFor(() => expect(input()).toHaveFocus())
    })

    it('ends on ✕ "Schließen" with the focus in the input', async () => {
      const { user, dialog } = await openTour()
      await user.click(within(dialog).getByRole('button', { name: 'Schließen' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      await waitFor(() => expect(input()).toHaveFocus())
    })

    it('keeps Tab inside the card and reaches every button of it', async () => {
      const { user, dialog } = await openTour()
      await user.keyboard('{ArrowRight}')
      const button = (name: string) => within(dialog).getByRole('button', { name })

      await user.tab()
      expect(button('Schließen')).toHaveFocus()
      await user.tab()
      expect(button('Zurück')).toHaveFocus()
      await user.tab()
      expect(button('Weiter')).toHaveFocus()
      await user.tab({ shift: true })
      expect(button('Zurück')).toHaveFocus()
    })

    it('leaves the focus to a modal opened above the tour', async () => {
      const { user } = await openTour()
      renderWithProviders(
        <ViewDialog title="Darüber" onClose={() => undefined}>
          <TextField label="Feld darüber" />
        </ViewDialog>,
      )
      const upper = await screen.findByRole('textbox', { name: 'Feld darüber' })

      await user.click(upper)
      await user.keyboard('abc')

      expect(upper).toHaveFocus()
      expect(upper).toHaveValue('abc')
    })

    it('ends below 900 px on the chats behind the menu button', async () => {
      window.matchMedia = matchMediaFor(false)
      const { user } = await openTour()
      for (let i = 0; i < 2; i++) await user.keyboard('{ArrowRight}')
      expect(screen.getByRole('dialog', { name: 'Ihre Chats' })).toHaveTextContent(
        'Ebenfalls hinter diesem Knopf',
      )
      expect(screen.getByText('3 von 3')).toBeInTheDocument()
    })

    it('reports neither the tour nor its progress to the server', async () => {
      const requests = recordRequests()
      const { user } = await openTour()
      for (let i = 0; i < 2; i++) await user.keyboard('{ArrowRight}')
      await user.keyboard('{ArrowLeft}{ArrowRight}')
      await user.click(screen.getByRole('button', { name: 'Fertig' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

      expect(requests).toEqual([])
    })
  })
})
