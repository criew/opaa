import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Route, Routes } from 'react-router'
import { renderWithProviders } from '@/test/test-utils'
import { ChangePasswordPage } from '@/features/auth/routes'
import SettingsPage from './SettingsPage'
import { useAuthStore } from '@/shared/session/authStore'
import { useUiStore } from '@/shared/stores/uiStore'
import { OPAA_BRANDING, useBrandingStore } from '@/shared/branding/brandingStore'
import { mockLocalAccount } from '@/shared/mocks/authFixtures'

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
    expect(await screen.findByRole('heading', { name: 'Verbundene Konten' })).toBeInTheDocument()
    expect(await screen.findByText('Zugang Nextcloud intern')).toBeInTheDocument()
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

  it('offers no speech input tab while the operation has switched it off', async () => {
    useAuthStore.setState({ features: { speechInput: false } })
    try {
      renderWithProviders(
        <Routes>
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/settings/:tab" element={<SettingsPage />} />
        </Routes>,
        { withRouter: true, initialRoute: '/settings/speech' },
      )

      const tabs = await screen.findAllByRole('tab')
      expect(tabs.map((tab) => tab.textContent)).not.toContain('Spracheingabe')
      expect(screen.getByRole('tab', { name: 'Allgemein' })).toHaveAttribute(
        'aria-selected',
        'true',
      )
    } finally {
      useAuthStore.setState({ features: {} })
    }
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
