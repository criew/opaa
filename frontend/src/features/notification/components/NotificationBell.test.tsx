import { describe, expect, it } from 'vitest'
import { Route, Routes } from 'react-router'
import { http, HttpResponse } from 'msw'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { server } from '@/test/server'
import { renderWithProviders, setMockAuthState } from '@/test/test-utils'
import { useAuthStore } from '@/shared/session/authStore'
import NotificationBell from './NotificationBell'

describe('NotificationBell (#203)', () => {
  it('renders nothing when the user is not authenticated', () => {
    useAuthStore.setState({ isAuthenticated: false })
    renderWithProviders(<NotificationBell />, { withRouter: true })

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('shows the unread count and lists notifications when authenticated', async () => {
    setMockAuthState()
    server.use(
      http.get('/api/v1/notifications', () =>
        HttpResponse.json([
          {
            id: 'n1',
            type: 'ASSET_ASSOCIATED_TO_MIXED_SPACE',
            title: 'Ihre Bibliothek wurde in einem Space bereitgestellt',
            body: 'Die Bibliothek "Rechtsquellen" wurde im Space "Team A" bereitgestellt.',
            readAt: null,
            createdAt: '2026-03-01T10:00:00Z',
          },
        ]),
      ),
    )
    const user = userEvent.setup()
    renderWithProviders(<NotificationBell />, { withRouter: true })

    await waitFor(() => {
      expect(screen.getByLabelText('Benachrichtigungen, 1 ungelesen')).toBeInTheDocument()
    })

    await user.click(screen.getByLabelText('Benachrichtigungen, 1 ungelesen'))

    expect(
      screen.getByText('Ihre Bibliothek wurde in einem Space bereitgestellt'),
    ).toBeInTheDocument()
  })

  it('marks a notification read with its button', async () => {
    setMockAuthState()
    let markedRead = false
    server.use(
      http.get('/api/v1/notifications', () =>
        HttpResponse.json([
          {
            id: 'n1',
            type: 'ASSET_ASSOCIATED_TO_MIXED_SPACE',
            title: 'Ungelesene Benachrichtigung',
            readAt: null,
            createdAt: '2026-03-01T10:00:00Z',
          },
        ]),
      ),
      http.post('/api/v1/notifications/n1/read', () => {
        markedRead = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const user = userEvent.setup()
    renderWithProviders(<NotificationBell />, { withRouter: true })

    await waitFor(() => {
      expect(screen.getByLabelText('Benachrichtigungen, 1 ungelesen')).toBeInTheDocument()
    })
    await user.click(screen.getByLabelText('Benachrichtigungen, 1 ungelesen'))
    await user.click(await screen.findByRole('button', { name: 'Als gelesen markieren' }))

    await waitFor(() => {
      expect(markedRead).toBe(true)
    })
    expect(
      await screen.findByRole('button', {
        name: 'Benachrichtigungen, keine ungelesenen',
        hidden: true,
      }),
    ).toBeInTheDocument()
  })

  // regression guard for WCAG 2.5.3: the badge's text is the button's only visible text, so the
  // name carries it word for word and there is no hidden "0" when nothing is unread.
  it.each([
    [0, 'Benachrichtigungen, keine ungelesenen', null],
    [3, 'Benachrichtigungen, 3 ungelesen', '3'],
    [120, 'Benachrichtigungen, 99+ ungelesen', '99+'],
  ])('names the bell after its badge for %i unread', async (unread, name, badgeText) => {
    setMockAuthState()
    server.use(
      http.get('/api/v1/notifications', () =>
        HttpResponse.json(
          Array.from({ length: unread }, (_, i) => ({
            id: `n${i}`,
            type: 'ASSET_ASSOCIATED_TO_MIXED_SPACE',
            title: `Meldung ${i}`,
            readAt: null,
            createdAt: '2026-03-01T10:00:00Z',
          })),
        ),
      ),
    )
    renderWithProviders(<NotificationBell />, { withRouter: true })

    const bell = await screen.findByRole('button', { name })
    if (badgeText === null) {
      expect(bell).toHaveTextContent(/^$/)
      expect(bell).not.toHaveAttribute('data-tip-trigger')
    } else {
      expect(bell).toHaveTextContent(badgeText)
      // The tip "Neue Benachrichtigung" becomes relevant at the first unread one.
      expect(bell).toHaveAttribute('data-tip-trigger', 'unread-notifications')
    }
  })

  it.each([
    ['CONNECTION_EXPIRED', 'Verbindung abgelaufen: Zugang „Nextcloud intern“'],
    ['CONNECTION_ENDED', 'Verbindung getrennt: Zugang „Nextcloud intern“'],
  ])('leads from %s to the page "Verbundene Konten"', async (type, title) => {
    setMockAuthState()
    server.use(
      http.get('/api/v1/notifications', () =>
        HttpResponse.json([
          {
            id: 'n-expired',
            type,
            title,
            readAt: null,
            createdAt: '2026-10-01T10:00:00Z',
          },
        ]),
      ),
      http.post(
        '/api/v1/notifications/n-expired/read',
        () => new HttpResponse(null, { status: 204 }),
      ),
    )
    const user = userEvent.setup()
    renderWithProviders(
      <Routes>
        <Route path="/" element={<NotificationBell />} />
        <Route path="/settings/accounts" element={<p>Seite Verbundene Konten</p>} />
      </Routes>,
      { withRouter: true },
    )

    await user.click(await screen.findByLabelText('Benachrichtigungen, 1 ungelesen'))
    await user.click(screen.getByText(title))

    expect(await screen.findByText('Seite Verbundene Konten')).toBeInTheDocument()
  })

  it('opens as a named panel on the right', async () => {
    setMockAuthState()
    server.use(http.get('/api/v1/notifications', () => HttpResponse.json([])))
    const user = userEvent.setup()
    renderWithProviders(<NotificationBell />, { withRouter: true })

    await user.click(await screen.findByLabelText('Benachrichtigungen, keine ungelesenen'))

    expect(await screen.findByRole('dialog', { name: 'Benachrichtigungen' })).toBeInTheDocument()
    expect(await screen.findByText('Keine Benachrichtigungen.')).toBeInTheDocument()
  })

  it('deletes a notification and drops it from the list', async () => {
    setMockAuthState()
    let deleted = false
    server.use(
      http.get('/api/v1/notifications', () =>
        HttpResponse.json(
          deleted
            ? []
            : [
                {
                  id: 'n1',
                  type: 'GROUP_MEMBER_ADDED',
                  title: 'Sie wurden in die Gruppe „Team A“ aufgenommen',
                  readAt: '2026-03-01T11:00:00Z',
                  createdAt: '2026-03-01T10:00:00Z',
                },
              ],
        ),
      ),
      http.delete('/api/v1/notifications/n1', () => {
        deleted = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const user = userEvent.setup()
    renderWithProviders(<NotificationBell />, { withRouter: true })

    await user.click(await screen.findByLabelText('Benachrichtigungen, keine ungelesenen'))
    await screen.findByText('Sie wurden in die Gruppe „Team A“ aufgenommen')
    await user.click(screen.getByRole('button', { name: 'Löschen' }))
    expect(deleted).toBe(false)
    await user.click(
      within(
        await screen.findByRole('dialog', { name: 'Diese Benachrichtigung löschen?' }),
      ).getByRole('button', { name: 'Löschen' }),
    )

    await waitFor(() => {
      expect(
        screen.queryByText('Sie wurden in die Gruppe „Team A“ aufgenommen'),
      ).not.toBeInTheDocument()
    })
    expect(deleted).toBe(true)
  })

  it('marks all read at once', async () => {
    setMockAuthState()
    let allRead = false
    server.use(
      http.get('/api/v1/notifications', () =>
        HttpResponse.json(
          ['a', 'b'].map((id) => ({
            id,
            type: 'GROUP_MEMBER_ADDED',
            title: `Meldung ${id}`,
            readAt: allRead ? '2026-03-01T11:00:00Z' : null,
            createdAt: '2026-03-01T10:00:00Z',
          })),
        ),
      ),
      http.post('/api/v1/notifications/read-all', () => {
        allRead = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const user = userEvent.setup()
    renderWithProviders(<NotificationBell />, { withRouter: true })

    await user.click(await screen.findByLabelText('Benachrichtigungen, 2 ungelesen'))
    await user.click(await screen.findByRole('button', { name: 'Alle als gelesen markieren' }))

    expect(
      await screen.findByRole('button', {
        name: 'Benachrichtigungen, keine ungelesenen',
        hidden: true,
      }),
    ).toBeInTheDocument()
    expect(allRead).toBe(true)
  })

  it('narrows the list by category', async () => {
    setMockAuthState()
    server.use(
      http.get('/api/v1/notifications', () =>
        HttpResponse.json([
          {
            id: 'g',
            type: 'GROUP_MEMBER_ADDED',
            title: 'Gruppenmeldung',
            readAt: null,
            createdAt: '2026-03-01T10:00:00Z',
          },
          {
            id: 'c',
            type: 'CONNECTION_EXPIRING',
            title: 'Verbindungsmeldung',
            readAt: null,
            createdAt: '2026-03-01T09:00:00Z',
          },
        ]),
      ),
    )
    const user = userEvent.setup()
    renderWithProviders(<NotificationBell />, { withRouter: true })

    await user.click(await screen.findByLabelText('Benachrichtigungen, 2 ungelesen'))
    const chip = await screen.findByRole('button', { name: 'Verbindungen' })
    expect(chip).toHaveAttribute('aria-pressed', 'false')
    await user.click(chip)

    expect(chip).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Verbindungsmeldung')).toBeInTheDocument()
    expect(screen.queryByText('Gruppenmeldung')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Konto & Rechte' })).toBeInTheDocument()
  })

  it('offers no filter for a single category', async () => {
    setMockAuthState()
    server.use(
      http.get('/api/v1/notifications', () =>
        HttpResponse.json(
          ['GROUP_MEMBER_ADDED', 'GROUP_MEMBER_REMOVED'].map((type, i) => ({
            id: `n${i}`,
            type,
            title: `Meldung ${i}`,
            readAt: null,
            createdAt: '2026-03-01T10:00:00Z',
          })),
        ),
      ),
    )
    const user = userEvent.setup()
    renderWithProviders(<NotificationBell />, { withRouter: true })

    await user.click(await screen.findByLabelText('Benachrichtigungen, 2 ungelesen'))
    await screen.findByText('Meldung 0')

    expect(screen.queryByRole('group', { name: 'Filter' })).not.toBeInTheDocument()
  })

  it('keeps the list and says so when reloading fails', async () => {
    setMockAuthState()
    let fail = false
    server.use(
      http.get('/api/v1/notifications', () =>
        fail
          ? HttpResponse.json({ message: 'kaputt' }, { status: 500 })
          : HttpResponse.json([
              {
                id: 'n1',
                type: 'GROUP_MEMBER_ADDED',
                title: 'Bleibt stehen',
                readAt: null,
                createdAt: '2026-03-01T10:00:00Z',
              },
            ]),
      ),
    )
    const user = userEvent.setup()
    renderWithProviders(<NotificationBell />, { withRouter: true })
    const bell = await screen.findByLabelText('Benachrichtigungen, 1 ungelesen')
    fail = true

    await user.click(bell)

    expect(
      await screen.findByText('Benachrichtigungen konnten nicht geladen werden.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Bleibt stehen')).toBeInTheDocument()
  })

  it('keeps the entry when deleting fails', async () => {
    setMockAuthState()
    server.use(
      http.get('/api/v1/notifications', () =>
        HttpResponse.json([
          {
            id: 'n1',
            type: 'GROUP_MEMBER_ADDED',
            title: 'Nicht löschbar',
            readAt: null,
            createdAt: '2026-03-01T10:00:00Z',
          },
        ]),
      ),
      http.delete('/api/v1/notifications/n1', () =>
        HttpResponse.json({ message: 'kaputt' }, { status: 500 }),
      ),
    )
    const user = userEvent.setup()
    renderWithProviders(<NotificationBell />, { withRouter: true })

    await user.click(await screen.findByLabelText('Benachrichtigungen, 1 ungelesen'))
    await screen.findByText('Nicht löschbar')
    await user.click(screen.getByRole('button', { name: 'Löschen' }))
    await user.click(
      within(
        await screen.findByRole('dialog', { name: 'Diese Benachrichtigung löschen?' }),
      ).getByRole('button', { name: 'Löschen' }),
    )

    await waitFor(() => {
      expect(screen.getByText('Nicht löschbar')).toBeInTheDocument()
    })
    expect(screen.getByRole('dialog', { name: 'Benachrichtigungen' })).toBeInTheDocument()
  })

  it('keeps the entries unread when marking all fails', async () => {
    setMockAuthState()
    server.use(
      http.get('/api/v1/notifications', () =>
        HttpResponse.json([
          {
            id: 'n1',
            type: 'GROUP_MEMBER_ADDED',
            title: 'Bleibt ungelesen',
            readAt: null,
            createdAt: '2026-03-01T10:00:00Z',
          },
        ]),
      ),
      http.post('/api/v1/notifications/read-all', () =>
        HttpResponse.json({ message: 'kaputt' }, { status: 500 }),
      ),
    )
    const user = userEvent.setup()
    renderWithProviders(<NotificationBell />, { withRouter: true })

    await user.click(await screen.findByLabelText('Benachrichtigungen, 1 ungelesen'))
    await user.click(await screen.findByRole('button', { name: 'Alle als gelesen markieren' }))

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Benachrichtigungen, 1 ungelesen', hidden: true }),
      ).toBeInTheDocument()
    })
  })
})
