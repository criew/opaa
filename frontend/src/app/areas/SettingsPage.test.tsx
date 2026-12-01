import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Route, Routes } from 'react-router'
import { renderWithProviders } from '@/test/test-utils'
import { ChangePasswordPage } from '@/features/auth/routes'
import SettingsPage from './SettingsPage'
import { useAuthStore } from '@/shared/session/authStore'
import { useUiStore } from '@/shared/stores/uiStore'
import { OPAA_BRANDING, useBrandingStore } from '@/shared/branding/brandingStore'
import { mockLocalAccount } from '@/shared/mocks/authFixtures'
import { server } from '@/test/server'
import {
  mockTranscriptionAvailability,
  mockTranscriptionVocabulary,
} from '@/features/chat/mocks/transcriptionHandlers'

function renderPage() {
  return renderWithProviders(<SettingsPage />, { withRouter: true, initialRoute: '/settings' })
}

describe('SettingsPage', () => {
  beforeEach(() => {
    useBrandingStore.setState({ branding: OPAA_BRANDING })
    useUiStore.setState({ themeMode: 'system' })
    useAuthStore.setState({
      user: {
        id: 'user-1',
        email: 'b.wagner@example.de',
        displayName: 'B. Wagner',
        systemRole: 'USER',
      },
      mode: 'oidc',
      isAuthenticated: true,
      isLoading: false,
      sessionKind: 'oidc',
    })
  })

  it('renders as a global page: heading, badge and scope note (#788)', () => {
    renderPage()

    expect(
      screen.getByRole('heading', { level: 1, name: 'Ihre Einstellungen' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Global')).toBeInTheDocument()
    expect(screen.getByText('Gelten für Sie persönlich in allen Spaces.')).toBeInTheDocument()
  })

  it('shows the profile block with name and address only - display only', () => {
    renderPage()

    expect(screen.getByText('B. Wagner')).toBeInTheDocument()
    expect(screen.getByText('b.wagner@example.de')).toBeInTheDocument()
    expect(screen.queryByText(/angemeldet/)).not.toBeInTheDocument()
    // Editing name, language or picture needs backend support that does not exist (Abgrenzung).
    expect(screen.queryAllByRole('textbox')).toHaveLength(0)
    expect(screen.queryByText('Bild ändern')).not.toBeInTheDocument()
  })

  it('offers light, system and dark - the own choice, without an operator default', async () => {
    const user = userEvent.setup()
    renderPage()

    expect(screen.getByRole('button', { name: 'System' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Dunkel' }))

    expect(useUiStore.getState().themeMode).toBe('dark')
    expect(screen.queryByText(/Vorgabe/)).not.toBeInTheDocument()
    expect(screen.queryByText('Erscheinungsbild des Hauses')).not.toBeInTheDocument()
  })

  it('survives an empty display name from the IdP instead of crashing (#800)', () => {
    // `('')[0].toUpperCase()` throws unless userInitial guards it - `??` only skips
    // null/undefined, an empty string walks straight into the indexing.
    useAuthStore.setState({
      user: { id: 'user-4', email: 'x@y.example', displayName: '', systemRole: 'USER' },
      mode: 'oidc',
    })
    renderPage()

    expect(screen.getAllByText(/x@y\.example/)).toHaveLength(1)
  })

  it('does not repeat the e-mail when it already serves as the name line', () => {
    // Without a displayName the name line falls back to the
    // address - the meta line must then carry only the sign-in method.
    useAuthStore.setState({
      user: { id: 'user-3', email: 'x@y.example', displayName: null, systemRole: 'USER' },
      mode: 'oidc',
    })
    renderPage()

    expect(screen.getAllByText(/x@y\.example/)).toHaveLength(1)
  })

  // ADR-0033, Entscheidung 11: the creation reason belongs to the person's own self-disclosure.
  it('shows the creation reason a system administrator recorded', () => {
    useAuthStore.setState({
      user: {
        id: 'user-1',
        email: 'b.wagner@example.de',
        displayName: 'B. Wagner',
        systemRole: 'USER',
        createdReason: 'Projektbefristung Digitalisierung bis 31.12.2026',
      },
      sessionKind: 'local',
    })
    renderPage()

    expect(screen.getByText('Anlass des Kontos')).toBeInTheDocument()
    expect(screen.getByText('Projektbefristung Digitalisierung bis 31.12.2026')).toBeInTheDocument()
  })

  it('leaves the creation reason out for an account that has none', () => {
    renderPage()
    expect(screen.queryByText('Anlass des Kontos')).not.toBeInTheDocument()
  })

  /**
   * The password section belongs to local accounts only. Walked rather than asserted on the
   * `href`: what matters is that the button reaches the page **and** hands it the way back, so a
   * voluntary change ends here instead of on the chat page - an `href` assertion would pass even if
   * the return target were missing.
   */
  it('leads a local session to the password page and back again', async () => {
    useAuthStore.setState({ sessionKind: 'local', token: 'lokales-token' })
    renderWithProviders(
      <Routes>
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/account/password" element={<ChangePasswordPage />} />
      </Routes>,
      // The password page brings an AuthLayout with a NotificationHost of its own; a second host
      // from the helper would show every popup twice.
      { withRouter: true, initialRoute: '/settings', withNotificationHost: false },
    )

    await userEvent.click(screen.getByRole('button', { name: /^Ändern\s?Passwort/ }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Passwort ändern' }),
    ).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Aktuelles Passwort'), mockLocalAccount.password)
    await userEvent.type(screen.getByLabelText('Neues Passwort'), 'Sommerregen-42x')
    await userEvent.type(screen.getByLabelText('Neues Passwort wiederholen'), 'Sommerregen-42x')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ihre Einstellungen' }),
    ).toBeInTheDocument()
  }, 15_000)

  it('leaves the account section out for a provider session', () => {
    renderPage()

    expect(screen.queryByText('Ihr Konto')).not.toBeInTheDocument()
    expect(screen.queryByText('Passwort')).not.toBeInTheDocument()
  })

  it('says nothing about passwords in the development sign-in', () => {
    useAuthStore.setState({ mode: 'dev', sessionKind: null })
    renderPage()

    expect(screen.queryByText('Passwort')).not.toBeInTheDocument()
  })

  it('has the connected accounts as a tab of their own', async () => {
    renderWithProviders(
      <Routes>
        <Route path="/settings/:tab" element={<SettingsPage />} />
      </Routes>,
      { withRouter: true, initialRoute: '/settings/accounts' },
    )

    expect(screen.getByRole('tab', { name: 'Verbundene Konten', selected: true })).toBeVisible()
    // guidelines 5.12: no heading repeats the tab's name
    expect(await screen.findByRole('heading', { name: 'Ihre Konten' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Verbundene Konten' })).not.toBeInTheDocument()
    expect(await screen.findByText('Zugang Nextcloud intern')).toBeInTheDocument()
  })

  it('has the vocabulary of speech input as a tab of its own, not under „Allgemein“', async () => {
    renderWithProviders(
      <Routes>
        <Route path="/settings/:tab" element={<SettingsPage />} />
      </Routes>,
      { withRouter: true, initialRoute: '/settings/speech' },
    )

    expect(screen.getByRole('tab', { name: 'Spracheingabe', selected: true })).toBeVisible()
    expect(await screen.findByLabelText('Begriff')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Spracheingabe' })).not.toBeInTheDocument()
  })

  it('has the own data as a tab of their own, with the hint against compelled disclosure', async () => {
    renderWithProviders(
      <Routes>
        <Route path="/settings/:tab" element={<SettingsPage />} />
      </Routes>,
      { withRouter: true, initialRoute: '/settings/data' },
    )

    expect(screen.getByRole('tab', { name: 'Meine Daten', selected: true })).toBeVisible()
    expect(
      screen.getByText(
        'Diese Auskunft ist nur für Sie. Niemand darf verlangen, dass Sie sie vorlegen oder weitergeben.',
      ),
    ).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Daten herunterladen' })).toBeInTheDocument()
  })

  // regression guard for #3955: what the installation or the person's rights do not offer is not shown at all.
  describe('nur, was die Installation und die Rechte erlauben', () => {
    function renderTab(route: string) {
      return renderWithProviders(
        <Routes>
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/settings/:tab" element={<SettingsPage />} />
        </Routes>,
        { withRouter: true, initialRoute: route },
      )
    }

    const answered = new Set<string>()
    const record = ({ request }: { request: Request }) => {
      answered.add(new URL(request.url).pathname)
    }
    beforeEach(() => {
      answered.clear()
      server.events.on('response:mocked', record)
    })
    afterEach(() => {
      server.events.removeListener('response:mocked', record)
    })

    /** Waits until every named endpoint has answered and React has taken the answers in. */
    async function afterAnswers(...paths: string[]) {
      await waitFor(() => expect(paths.filter((path) => !answered.has(path))).toEqual([]))
      for (let tick = 0; tick < 5; tick++) await new Promise((resolve) => setTimeout(resolve, 0))
    }

    /** The channel and the libraries a new token may name: none while the channel is closed. */
    function channel(enabled: boolean, eligible = enabled) {
      server.use(
        http.get('*/api/v1/external-access/settings', () =>
          HttpResponse.json({ enabled, tokenMaxLifetimeDays: 90 }),
        ),
        http.get('*/api/v1/external-access/eligible-libraries', () =>
          HttpResponse.json({
            libraries: eligible
              ? [
                  {
                    id: 'library-1',
                    name: 'Rechtsquellen',
                    releaseExpiresAt: null,
                    favorite: false,
                  },
                ]
              : [],
          }),
        ),
      )
    }

    function ownTokens(statuses: string[]) {
      server.use(
        http.get('*/api/v1/external-access/tokens', () =>
          HttpResponse.json({
            tokens: statuses.map((status, index) => ({
              id: `token-${index}`,
              name: `Token ${index}`,
              prefix: `opaa_pat_${index}`,
              libraries: [],
              createdAt: '2026-11-01T08:00:00Z',
              expiresAt: '2027-01-01T08:00:00Z',
              lastUsedOn: null,
              status,
            })),
          }),
        ),
      )
    }

    function connectedAccounts(connectable: boolean) {
      server.use(
        http.get('*/api/v1/me/connected-accounts', () =>
          HttpResponse.json({
            accounts: [],
            connectable: connectable
              ? [
                  {
                    profileId: 'connection-profile-opendesk',
                    name: 'Zugang openDesk',
                    sourceType: 'NEXTCLOUD',
                    authMethod: 'PERSONAL_SECRET',
                    secretForm: 'TOKEN',
                  },
                ]
              : [],
            missingAccess: { responsible: 'Systemverwaltung', text: 'Fragen Sie nach.' },
          }),
        ),
      )
    }

    function tabNames() {
      return screen.getAllByRole('tab').map((tab) => tab.textContent)
    }

    it('lässt die Zugangstokens weg, solange der Kanal zu ist und kein gültiges Token besteht', async () => {
      channel(false)
      ownTokens(['REVOKED', 'EXPIRED'])
      renderTab('/settings')

      await afterAnswers(
        '/api/v1/external-access/eligible-libraries',
        '/api/v1/external-access/tokens',
      )
      expect(tabNames()).not.toContain('Zugangstokens')
    })

    it('leitet die Adresse der Zugangstokens dann zu „Allgemein“ um', async () => {
      channel(false)
      ownTokens([])
      renderTab('/settings/tokens')

      await waitFor(() =>
        expect(screen.getByRole('tab', { name: 'Allgemein' })).toHaveAttribute(
          'aria-selected',
          'true',
        ),
      )
      expect(screen.queryByRole('tab', { name: 'Zugangstokens' })).not.toBeInTheDocument()
    })

    it('zeigt die Zugangstokens bei geschlossenem Kanal, solange ein gültiges Token zu widerrufen ist', async () => {
      channel(false)
      ownTokens(['ACTIVE'])
      renderTab('/settings')

      expect(await screen.findByRole('tab', { name: 'Zugangstokens' })).toBeVisible()
    })

    it('lässt die Zugangstokens bei offenem Kanal weg, wenn keine Bibliothek wählbar ist und kein gültiges Token besteht', async () => {
      channel(true, false)
      ownTokens(['EXPIRED'])
      renderTab('/settings')

      await afterAnswers(
        '/api/v1/external-access/eligible-libraries',
        '/api/v1/external-access/tokens',
      )
      expect(tabNames()).not.toContain('Zugangstokens')
    })

    it('zeigt die Zugangstokens bei offenem Kanal und wählbarer Bibliothek auch ohne eigenes Token', async () => {
      channel(true)
      ownTokens([])
      renderTab('/settings')

      expect(await screen.findByRole('tab', { name: 'Zugangstokens' })).toBeVisible()
    })

    it('lässt „Verbundene Konten“ weg, wenn nichts verbunden ist und kein Zugang freigegeben', async () => {
      connectedAccounts(false)
      renderTab('/settings')

      await afterAnswers('/api/v1/me/connected-accounts')
      expect(tabNames()).not.toContain('Verbundene Konten')
    })

    it('zeigt „Verbundene Konten“, sobald ein Zugang zum Verbinden freigegeben ist', async () => {
      connectedAccounts(true)
      renderTab('/settings')

      expect(await screen.findByRole('tab', { name: 'Verbundene Konten' })).toBeVisible()
    })

    it('lässt den Reiter „Spracheingabe“ weg, solange das Diktat nicht nutzbar ist und keine Liste besteht', async () => {
      mockTranscriptionAvailability.available = false
      mockTranscriptionVocabulary.value = ''
      try {
        renderTab('/settings/speech')
        await afterAnswers(
          '/api/v1/transcriptions/availability',
          '/api/v1/me/transcription-vocabulary',
        )
        // the redirect to „Allgemein“ renders after the answers; wait for it, not for a tick count
        expect(await screen.findByRole('tab', { name: 'Allgemein', selected: true })).toBeVisible()
        expect(screen.queryByRole('tab', { name: 'Spracheingabe' })).not.toBeInTheDocument()
      } finally {
        mockTranscriptionAvailability.available = true
      }
    })

    it('zeigt den Reiter „Spracheingabe“ ohne nutzbares Diktat, solange eine Liste besteht', async () => {
      mockTranscriptionAvailability.available = false
      mockTranscriptionVocabulary.value = 'Referat Z 4'
      try {
        renderTab('/settings/speech')
        expect(await screen.findByText('Referat Z 4')).toBeInTheDocument()
        expect(screen.getByRole('tab', { name: 'Spracheingabe', selected: true })).toBeVisible()
      } finally {
        mockTranscriptionAvailability.available = true
        mockTranscriptionVocabulary.value = ''
      }
    })

    it('lässt den Reiter „Spracheingabe“ weg, solange der Betrieb sie ausgeschaltet hat', async () => {
      useAuthStore.setState({ features: { speechInput: false } })
      try {
        renderTab('/settings/speech')
        expect(await screen.findByRole('tab', { name: 'Allgemein', selected: true })).toBeVisible()
        expect(screen.queryByRole('tab', { name: 'Spracheingabe' })).not.toBeInTheDocument()
      } finally {
        useAuthStore.setState({ features: {} })
      }
    })
  })

  describe('ohne externe KI-Werkzeuge (Feature-Flag aus)', () => {
    afterEach(() => {
      useAuthStore.setState({ features: {} })
    })

    it('offers no access token area, also not through the address', async () => {
      useAuthStore.setState({ features: { externalAccess: false } })
      renderWithProviders(
        <Routes>
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/settings/:tab" element={<SettingsPage />} />
        </Routes>,
        { withRouter: true, initialRoute: '/settings/tokens' },
      )

      const tabs = await screen.findAllByRole('tab')
      expect(tabs.map((tab) => tab.textContent)).not.toContain('Zugangstokens')
      expect(screen.getByRole('tab', { name: 'Allgemein' })).toHaveAttribute(
        'aria-selected',
        'true',
      )
    })
  })
})
