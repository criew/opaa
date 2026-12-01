import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { server } from '@/test/server'
import { leaveFor } from '@/shared/api/leaveApp'
import { answerConfirm, renderWithProviders, waitForDialogClosed } from '@/test/test-utils'
import type {
  ConnectedAccount,
  ConnectedAccountConnectRequest,
  ConnectedAccountsOverview,
} from '@/shared/api/types'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import type { AccountConnectedState, NewPrivateLibraryState } from '@/shared/routes'
import ConnectedAccountsSection from './ConnectedAccountsSection'

vi.mock('@/shared/api/leaveApp', () => ({ leaveFor: vi.fn() }))

const ME = '/api/v1/me/connected-accounts'
const AUTHORIZATIONS = '/api/v1/connections/authorizations'

const PROVIDER_PROFILE = {
  profileId: 'dropbox',
  name: 'Zugang Dropbox',
  sourceType: 'DROPBOX',
  authMethod: 'OAUTH' as const,
  secretForm: null,
}

afterEach(() => {
  vi.mocked(leaveFor).mockReset()
})

function account(overrides: Partial<ConnectedAccount>): ConnectedAccount {
  return {
    profileId: 'profile-1',
    profileName: 'Zugang Nextcloud intern',
    sourceType: 'NEXTCLOUD',
    authMethod: 'PERSONAL_SECRET',
    secretForm: 'USERNAME_AND_PASSWORD',
    state: 'CONNECTED',
    accountLabel: 'avogt',
    released: true,
    reconnectable: true,
    notice: null,
    responsible: null,
    connectedAt: '2026-09-20T08:00:00Z',
    reconnectedAt: null,
    usedBy: [],
    ...overrides,
  }
}

const MISSING = {
  responsible: 'Systemverwaltung',
  text: 'Zugänge für verbundene Konten legt die Systemverwaltung an und gibt sie frei.',
}

function serve(overview: ConnectedAccountsOverview) {
  server.use(http.get(ME, () => HttpResponse.json(overview)))
}

function renderSection() {
  return renderWithProviders(<ConnectedAccountsSection />, { withRouter: true })
}

function errorBody(status: number, error: string, code?: string) {
  return HttpResponse.json({ error, status, timestamp: '2026-10-04T00:00:00Z', code }, { status })
}

describe('ConnectedAccountsSection', () => {
  it('shows every state with its notice, who is in charge and the libraries using it', async () => {
    serve({
      accounts: [
        account({
          profileId: 'connected',
          profileName: 'Zugang verbunden',
          usedBy: [{ id: 'lib-1', name: 'Meine Ablage' }],
        }),
        account({
          profileId: 'expired',
          profileName: 'Zugang abgelaufen',
          state: 'EXPIRED',
          notice: 'Abgelaufen – bitte neu verbinden. Bis dahin wird der Inhalt nicht aktualisiert.',
        }),
        account({
          profileId: 'disconnected',
          profileName: 'Zugang getrennt',
          state: 'DISCONNECTED',
          usedBy: [{ id: 'lib-2', name: 'Projektordner' }],
        }),
        account({
          profileId: 'unreleased',
          profileName: 'Zugang Partner',
          released: false,
          notice: 'Nicht mehr freigegeben – die Verbindung läuft weiter.',
          responsible: 'Systemverwaltung',
        }),
        account({
          profileId: 'locked',
          profileName: 'Zugang Archiv',
          reconnectable: false,
          notice:
            'Der Zugang ist gesperrt; neu verbinden ist erst nach Aufhebung der Sperre möglich.',
          responsible: 'Systemverwaltung',
        }),
      ],
      connectable: [],
      missingAccess: MISSING,
    })
    renderSection()

    const connected = await screen.findByTestId('connected-account-connected')
    expect(within(connected).getByText('Verbunden')).toBeInTheDocument()
    expect(within(connected).getByRole('link', { name: 'Meine Ablage' })).toHaveAttribute(
      'href',
      '/libraries/lib-1',
    )
    expect(within(connected).getByText(/Konto: avogt/)).toBeInTheDocument()

    const expired = screen.getByTestId('connected-account-expired')
    expect(within(expired).getByText('Abgelaufen')).toBeInTheDocument()
    expect(within(expired).getByRole('button', { name: /Konto neu verbinden/ })).toBeInTheDocument()

    const disconnected = screen.getByTestId('connected-account-disconnected')
    expect(within(disconnected).getByText('Getrennt')).toBeInTheDocument()
    expect(disconnected).toHaveTextContent('· getrennt')
    expect(disconnected).not.toHaveTextContent('verbunden seit')
    expect(
      within(disconnected).getByRole('button', { name: 'Konto neu verbinden: Zugang getrennt' }),
    ).toHaveTextContent('Neu verbinden')
    expect(within(disconnected).queryByRole('button', { name: /trennen/ })).not.toBeInTheDocument()

    const unreleased = screen.getByTestId('connected-account-unreleased')
    expect(within(unreleased).getByText('Nicht mehr freigegeben')).toBeInTheDocument()
    expect(within(unreleased).getByTestId('connected-account-notice')).toHaveTextContent(
      'Nicht mehr freigegeben – die Verbindung läuft weiter. Zuständig: Systemverwaltung.',
    )

    const locked = screen.getByTestId('connected-account-locked')
    expect(within(locked).getByText('Zugang gesperrt')).toBeInTheDocument()
    expect(within(locked).queryByRole('button', { name: /verbinden/ })).not.toBeInTheDocument()
    expect(
      within(locked).getByRole('button', { name: 'Verbindung trennen: Zugang Archiv' }),
    ).toBeInTheDocument()

    // Guidelines 5.5: no label in a signal colour - a state is a dot before its word.
    expect(
      document.querySelectorAll(
        '.MuiChip-colorSuccess, .MuiChip-colorWarning, .MuiChip-colorError, .MuiChip-colorPrimary',
      ),
    ).toHaveLength(0)
  })

  it('explains connected accounts neutrally when there is none, and answers "Warum fehlt mein Zugang?"', async () => {
    serve({ accounts: [], connectable: [], missingAccess: MISSING })
    renderSection()

    expect(await screen.findByText(/Sie haben kein Konto verbunden/)).toBeInTheDocument()
    expect(screen.getByText(/alles andere in opaa funktioniert ohne/)).toBeInTheDocument()
    // one line at the bottom, no section of its own
    expect(screen.getByTestId('connected-accounts-missing')).toHaveTextContent(
      `Warum fehlt mein Zugang? ${MISSING.text} Zuständig: Systemverwaltung.`,
    )
    expect(screen.queryByRole('heading', { name: 'Ihre Konten' })).not.toBeInTheDocument()
  })

  // regression guard for #3955: what the person cannot connect is not shown, instead of saying that nothing is offered.
  it('leaves "Konto verbinden" out while there is nothing to connect', async () => {
    serve({ accounts: [account({})], connectable: [], missingAccess: MISSING })
    renderSection()

    expect(await screen.findByTestId('connected-accounts-missing')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Konto verbinden' })).not.toBeInTheDocument()
    expect(screen.queryByText(/noch keine Quellart/)).not.toBeInTheDocument()
    expect(screen.queryByText(/keinen weiteren Zugang/)).not.toBeInTheDocument()
  })

  it('names the source type of every account and of every profile to connect', async () => {
    serve({
      accounts: [account({})],
      connectable: [{ ...PROVIDER_PROFILE }],
      missingAccess: MISSING,
    })
    server.use(
      http.get('/api/v1/source-types', () =>
        HttpResponse.json([
          {
            type: 'NEXTCLOUD',
            displayName: 'Nextcloud',
            indexingRun: true,
            uploads: false,
            pushIntake: false,
            browsable: false,
            profileSupport: 'OPTIONAL',
            profileRequired: false,
            signIns: [],
            profileDefaults: [],
            serverAddress: { schemes: ['https'] },
            creatable: true,
            creatableWithOwnAddress: true,
            locked: false,
          },
        ]),
      ),
    )
    renderSection()

    const item = await screen.findByTestId('connected-account-profile-1')
    await waitFor(() => expect(item).toHaveTextContent('Quellart: Nextcloud'))
    // a type this installation does not describe is named by its key
    expect(screen.getByText(/Quellart: DROPBOX/)).toBeInTheDocument()
  })

  it('connects a new account with the generic token form and clears the secret', async () => {
    let sent: ConnectedAccountConnectRequest | null = null
    serve({
      accounts: [],
      connectable: [
        {
          profileId: 'opendesk',
          name: 'Zugang openDesk',
          sourceType: 'NEXTCLOUD',
          authMethod: 'PERSONAL_SECRET',
          secretForm: 'TOKEN',
        },
      ],
      missingAccess: MISSING,
    })
    server.use(
      http.put(`${ME}/opendesk`, async ({ request }) => {
        sent = (await request.json()) as ConnectedAccountConnectRequest
        return HttpResponse.json(
          account({ profileId: 'opendesk', profileName: 'Zugang openDesk', secretForm: 'TOKEN' }),
        )
      }),
    )
    const user = userEvent.setup()
    renderSection()

    await user.click(
      await screen.findByRole('button', { name: 'Konto verbinden: Zugang openDesk' }),
    )
    const dialog = screen.getByRole('dialog', { name: /Konto verbinden: Zugang openDesk/ })
    // says honestly who sees what - the audit sees the connection under a pseudonym
    expect(dialog).toHaveTextContent('Die Systemverwaltung sieht nur gerundete Anzahlen')
    expect(within(dialog).getByText(/im Verbindungsprotokoll der Revision/)).toHaveTextContent(
      'unter einem Pseudonym',
    )
    expect(dialog).not.toHaveTextContent('Nur Sie sehen, dass')
    expect(within(dialog).queryByLabelText(/Benutzername/)).not.toBeInTheDocument()
    const secret = within(dialog).getByLabelText(/App-Passwort oder Token/)
    expect(secret).toHaveAttribute('type', 'password')
    expect(secret).toHaveAttribute('autocomplete', 'new-password')
    expect(secret).toHaveValue('')
    await user.click(secret)
    await user.paste('geheim-123')
    await user.click(within(dialog).getByRole('button', { name: 'Verbinden' }))

    await waitForDialogClosed()
    expect(sent).toEqual({ username: null, secret: 'geheim-123' })
    expect(await screen.findByTestId('connected-account-hint')).toHaveTextContent(
      'Ihr Konto ist mit „Zugang openDesk“ verbunden.',
    )
    expect(screen.queryByDisplayValue('geheim-123')).not.toBeInTheDocument()
  })

  it('names a rejected sign-in (400) in German, keeps the user name and empties the secret field', async () => {
    serve({
      accounts: [],
      connectable: [
        {
          profileId: 'nextcloud',
          name: 'Zugang Nextcloud intern',
          sourceType: 'NEXTCLOUD',
          authMethod: 'PERSONAL_SECRET',
          secretForm: 'USERNAME_AND_PASSWORD',
        },
      ],
      missingAccess: MISSING,
    })
    server.use(
      http.put(`${ME}/nextcloud`, () =>
        errorBody(400, 'Die Anmeldung beim Zugang „Zugang Nextcloud intern“ ist fehlgeschlagen.'),
      ),
    )
    const user = userEvent.setup()
    renderSection()

    await user.click(
      await screen.findByRole('button', { name: /Konto verbinden: Zugang Nextcloud/ }),
    )
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByLabelText(/Benutzername/))
    await user.paste('avogt')
    await user.click(within(dialog).getByLabelText(/Passwort oder App-Passwort/))
    await user.paste('falsch')
    await user.click(within(dialog).getByRole('button', { name: 'Verbinden' }))

    const alert = await within(dialog).findByRole('alert')
    expect(alert).toHaveTextContent(
      'Die Anmeldung wurde nicht angenommen: Die Anmeldung beim Zugang „Zugang Nextcloud intern“ ist fehlgeschlagen.',
    )
    expect(alert).not.toHaveTextContent('falsch')
    expect(within(dialog).getByLabelText(/Benutzername/)).toHaveValue('avogt')
    expect(within(dialog).getByLabelText(/Passwort oder App-Passwort/)).toHaveValue('')
  })

  it.each([
    ['CAPABILITY_REQUIRED', /nicht freigegeben/],
    ['CONNECTOR_LOCKED', /Der Zugang ist gesperrt/],
  ])('explains a refusal 403 %s', async (code, text) => {
    serve({
      accounts: [],
      connectable: [
        {
          profileId: 'opendesk',
          name: 'Zugang openDesk',
          sourceType: 'NEXTCLOUD',
          authMethod: 'PERSONAL_SECRET',
          secretForm: 'TOKEN',
        },
      ],
      missingAccess: MISSING,
    })
    server.use(http.put(`${ME}/opendesk`, () => errorBody(403, 'Forbidden', code)))
    const user = userEvent.setup()
    renderSection()

    await user.click(
      await screen.findByRole('button', { name: 'Konto verbinden: Zugang openDesk' }),
    )
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByLabelText(/App-Passwort oder Token/))
    await user.paste('geheim')
    await user.click(within(dialog).getByRole('button', { name: 'Verbinden' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(text)
  })

  it('asks to connect again when the profile changed during the sign-in (409)', async () => {
    serve({
      accounts: [],
      connectable: [
        {
          profileId: 'opendesk',
          name: 'Zugang openDesk',
          sourceType: 'NEXTCLOUD',
          authMethod: 'PERSONAL_SECRET',
          secretForm: 'TOKEN',
        },
      ],
      missingAccess: MISSING,
    })
    server.use(
      http.put(`${ME}/opendesk`, () =>
        errorBody(
          409,
          'Der Zugang „Zugang openDesk“ wurde geändert, während Sie sich angemeldet haben. Bitte verbinden Sie erneut.',
          'CONNECTED_ACCOUNT_PROFILE_CHANGED',
        ),
      ),
    )
    const user = userEvent.setup()
    renderSection()

    await user.click(
      await screen.findByRole('button', { name: 'Konto verbinden: Zugang openDesk' }),
    )
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByLabelText(/App-Passwort oder Token/))
    await user.paste('geheim')
    await user.click(within(dialog).getByRole('button', { name: 'Verbinden' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'wurde geändert, während Sie sich angemeldet haben. Bitte verbinden Sie erneut.',
    )
  })

  it('reconnects an expired account with the user name entered last time', async () => {
    let sent: ConnectedAccountConnectRequest | null = null
    serve({
      accounts: [account({ state: 'EXPIRED' })],
      connectable: [],
      missingAccess: MISSING,
    })
    server.use(
      http.put(`${ME}/profile-1`, async ({ request }) => {
        sent = (await request.json()) as ConnectedAccountConnectRequest
        return HttpResponse.json(account({ reconnectedAt: '2026-10-04T08:00:00Z' }))
      }),
    )
    const user = userEvent.setup()
    renderSection()

    await user.click(
      await screen.findByRole('button', { name: 'Konto neu verbinden: Zugang Nextcloud intern' }),
    )
    const dialog = screen.getByRole('dialog', { name: /Konto neu verbinden/ })
    expect(within(dialog).getByLabelText(/Benutzername/)).toHaveValue('avogt')
    await user.click(within(dialog).getByLabelText(/Passwort oder App-Passwort/))
    await user.paste('neu-123')
    await user.click(within(dialog).getByRole('button', { name: 'Verbinden' }))

    await waitForDialogClosed()
    expect(sent).toEqual({ username: 'avogt', secret: 'neu-123' })
    // a reconnection is only confirmed; the private library is offered after a first connection
    expect(
      await screen.findByText('Ihr Konto ist mit „Zugang Nextcloud intern“ verbunden.'),
    ).toBeInTheDocument()
    expect(screen.queryByTestId('connected-account-hint')).not.toBeInTheDocument()
  })

  it('disconnects after a confirmation that says what happens to the libraries', async () => {
    let deleted = false
    serve({
      accounts: [account({ usedBy: [{ id: 'lib-1', name: 'Meine Ablage' }] })],
      connectable: [],
      missingAccess: MISSING,
    })
    server.use(
      http.delete(`${ME}/profile-1`, () => {
        deleted = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const user = userEvent.setup()
    renderSection()

    await user.click(
      await screen.findByRole('button', { name: 'Verbindung trennen: Zugang Nextcloud intern' }),
    )
    const confirm = await screen.findByRole('dialog', {
      name: 'Verbindung zu „Zugang Nextcloud intern“ trennen?',
    })
    expect(confirm).toHaveTextContent('sofort gelöscht')
    expect(confirm).toHaveTextContent(
      'Ihre Bibliothek „Meine Ablage“ ruht danach: Ihr Inhalt bleibt durchsuchbar',
    )
    await answerConfirm(user, 'Verbindung zu „Zugang Nextcloud intern“ trennen?', 'Trennen')

    await waitFor(() => expect(deleted).toBe(true))
  })

  it('sends one disconnection only, and takes a 404 of the second tab as done', async () => {
    let calls = 0
    serve({ accounts: [account({})], connectable: [], missingAccess: MISSING })
    server.use(
      http.delete(`${ME}/profile-1`, async () => {
        calls += 1
        await new Promise((resolve) => setTimeout(resolve, 50))
        return errorBody(404, 'Keine Verbindung zu diesem Zugang')
      }),
    )
    const user = userEvent.setup()
    renderSection()

    const button = await screen.findByRole('button', {
      name: 'Verbindung trennen: Zugang Nextcloud intern',
    })
    await user.click(button)
    await answerConfirm(user, /trennen\?/, 'Trennen')
    await waitFor(() => expect(button).toHaveAttribute('aria-busy', 'true'))
    await user.click(button)

    expect(
      await screen.findByText('Die Verbindung zu „Zugang Nextcloud intern“ ist getrennt.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Keine Verbindung zu diesem Zugang')).not.toBeInTheDocument()
    expect(calls).toBe(1)
  })

  it('tells before disconnecting an unreleased connection that no new one is possible', async () => {
    serve({
      accounts: [account({ released: false })],
      connectable: [],
      missingAccess: MISSING,
    })
    const user = userEvent.setup()
    renderSection()

    await user.click(
      await screen.findByRole('button', { name: 'Verbindung trennen: Zugang Nextcloud intern' }),
    )
    expect(await screen.findByRole('dialog', { name: /trennen\?/ })).toHaveTextContent(
      'können Sie danach hier kein Konto mehr verbinden',
    )
    await answerConfirm(user, /trennen\?/, 'Abbrechen')
  })

  it('connects an OAuth account at the provider after saying where it goes and what is logged', async () => {
    let started: unknown = null
    serve({ accounts: [], connectable: [PROVIDER_PROFILE], missingAccess: MISSING })
    server.use(
      http.post(AUTHORIZATIONS, async ({ request }) => {
        started = await request.json()
        return HttpResponse.json({
          authorizationUrl: 'https://provider.example/authorize?state=s',
          expiresAt: '2026-10-04T12:10:00Z',
        })
      }),
    )
    const user = userEvent.setup()
    renderSection()

    await user.click(
      await screen.findByRole('button', { name: 'Konto beim Anbieter verbinden: Zugang Dropbox' }),
    )
    const dialog = await screen.findByRole('dialog', {
      name: /Konto bei „Zugang Dropbox“ verbinden/,
    })
    expect(dialog).toHaveTextContent('zur Anmeldung beim Anbieter weitergeleitet')
    expect(dialog).toHaveTextContent('unter einem Pseudonym')
    await answerConfirm(user, /Konto bei „Zugang Dropbox“ verbinden/, 'Verbinden')

    await waitFor(() =>
      expect(leaveFor).toHaveBeenCalledWith('https://provider.example/authorize?state=s'),
    )
    expect(started).toEqual({ profileId: 'dropbox', purpose: 'ACCOUNT' })
  })

  it.each([
    [
      409,
      'Für die Anmeldung beim Anbieter fehlt die öffentliche Adresse von opaa (OPAA_PUBLIC_BASE_URL). Zuständig ist die Systemverwaltung.',
      'PUBLIC_BASE_URL_MISSING',
    ],
    [
      429,
      'Sie haben in den letzten Minuten bereits 10 Anmeldungen beim Anbieter begonnen. Bitte versuchen Sie es später erneut.',
      undefined,
    ],
  ])('stays when the consent cannot start (%i) and says why', async (status, message, code) => {
    serve({ accounts: [], connectable: [PROVIDER_PROFILE], missingAccess: MISSING })
    server.use(http.post(AUTHORIZATIONS, () => errorBody(status, message, code)))
    const user = userEvent.setup()
    renderSection()

    await user.click(
      await screen.findByRole('button', { name: 'Konto beim Anbieter verbinden: Zugang Dropbox' }),
    )
    await answerConfirm(user, /verbinden\?/, /^(Neu v|V)erbinden$/)

    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(leaveFor).not.toHaveBeenCalled()
    expect(
      screen.getByRole('button', { name: 'Konto beim Anbieter verbinden: Zugang Dropbox' }),
    ).toBeEnabled()
  })

  it('reconnects an OAuth account at the provider and flags a consent that ends soon', async () => {
    const soon = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString()
    const later = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString()
    serve({
      accounts: [
        account({
          profileId: 'dropbox',
          profileName: 'Zugang Dropbox',
          authMethod: 'OAUTH',
          secretForm: null,
          accountLabel: null,
          expiresAt: soon,
        }),
        account({
          profileId: 'box',
          profileName: 'Zugang Box',
          authMethod: 'OAUTH',
          secretForm: null,
          accountLabel: null,
          expiresAt: later,
        }),
      ],
      connectable: [],
      missingAccess: MISSING,
    })
    server.use(
      http.post(AUTHORIZATIONS, () =>
        HttpResponse.json({
          authorizationUrl: 'https://provider.example/authorize?state=r',
          expiresAt: '2026-10-04T12:10:00Z',
        }),
      ),
    )
    const user = userEvent.setup()
    renderSection()

    const dropbox = await screen.findByTestId('connected-account-dropbox')
    expect(within(dropbox).getByText(/^Zustimmung endet am/)).toBeInTheDocument()
    expect(dropbox).not.toHaveTextContent('lässt sich hier noch nicht neu verbinden')
    const box = screen.getByTestId('connected-account-box')
    expect(box).toHaveTextContent('Zustimmung gültig bis')
    expect(within(box).queryByText(/^Zustimmung endet am/)).not.toBeInTheDocument()

    await user.click(
      within(dropbox).getByRole('button', {
        name: 'Konto beim Anbieter neu verbinden: Zugang Dropbox',
      }),
    )
    await answerConfirm(user, /neu verbinden\?/, 'Neu verbinden')
    await waitFor(() =>
      expect(leaveFor).toHaveBeenCalledWith('https://provider.example/authorize?state=r'),
    )
  })

  it('tells a failed load apart from an empty list', async () => {
    server.use(http.get(ME, () => errorBody(500, 'Interner Fehler')))
    renderSection()

    expect(await screen.findByText('Interner Fehler')).toBeInTheDocument()
    expect(screen.queryByText(/Sie haben kein Konto verbunden/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Erneut laden' })).toBeInTheDocument()
  })

  describe('Reiter aufgeräumt', () => {
    const OPENDESK = {
      profileId: 'opendesk',
      name: 'Zugang openDesk',
      sourceType: 'NEXTCLOUD',
      authMethod: 'PERSONAL_SECRET' as const,
      secretForm: 'TOKEN' as const,
    }

    function capabilities(held: string[]) {
      server.use(
        http.get('/api/v1/me/capabilities', () => HttpResponse.json({ capabilities: held })),
      )
    }

    /** The wizard as far as the tab reaches it: the private account it hands on. */
    function WizardStub() {
      const location = useLocation()
      const start = (location.state as NewPrivateLibraryState | null)?.privateAccount
      return <p>{`Assistent: ${start?.profileId ?? '-'} (${start?.sourceType ?? '-'})`}</p>
    }

    function renderTab(initialState?: AccountConnectedState) {
      return renderWithProviders(
        <Routes>
          <Route
            path="/"
            element={<Navigate to="/settings/accounts" state={initialState ?? null} />}
          />
          <Route path="/settings/accounts" element={<ConnectedAccountsSection />} />
          <Route path="/libraries/new" element={<WizardStub />} />
        </Routes>,
        { withRouter: true },
      )
    }

    async function connectOpenDesk(user: ReturnType<typeof userEvent.setup>) {
      await user.click(
        await screen.findByRole('button', { name: 'Konto verbinden: Zugang openDesk' }),
      )
      const dialog = screen.getByRole('dialog', { name: /Konto verbinden: Zugang openDesk/ })
      await user.click(within(dialog).getByLabelText(/App-Passwort oder Token/))
      await user.paste('geheim-123')
      await user.click(within(dialog).getByRole('button', { name: 'Verbinden' }))
      await waitForDialogClosed()
    }

    function serveOpenDesk() {
      serve({ accounts: [], connectable: [OPENDESK], missingAccess: MISSING })
      server.use(
        http.put(`${ME}/opendesk`, () =>
          HttpResponse.json(
            account({ profileId: 'opendesk', profileName: 'Zugang openDesk', secretForm: 'TOKEN' }),
          ),
        ),
      )
    }

    it('says what an account is for, and offers each profile with a main button', async () => {
      serve({ accounts: [account({})], connectable: [OPENDESK], missingAccess: MISSING })
      renderTab()

      expect(
        await screen.findByText(/Dokumente aus Ihrem eigenen Konto bei einem Anbieter/),
      ).toBeInTheDocument()
      expect(await screen.findByRole('heading', { name: 'Ihre Konten' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Konto verbinden' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Konto verbinden: Zugang openDesk' })).toHaveClass(
        'MuiButton-contained',
      )
    })

    it('keeps the rest of the facts behind „Details“', async () => {
      const user = userEvent.setup()
      serve({
        accounts: [account({ usedBy: [{ id: 'lib-1', name: 'Meine Ablage' }] })],
        connectable: [],
        missingAccess: MISSING,
      })
      renderTab()

      const row = await screen.findByTestId('connected-account-profile-1')
      expect(row).toHaveTextContent('Konto: avogt · genutzt von Meine Ablage')
      const details = within(row).getByRole('button', { name: 'Details: Zugang Nextcloud intern' })
      expect(details).toHaveAttribute('aria-expanded', 'false')
      expect(within(row).getByText(/verbunden seit/)).not.toBeVisible()

      await user.click(details)
      expect(details).toHaveAttribute('aria-expanded', 'true')
      expect(within(row).getByText(/Anmeldung: .* · verbunden seit 20\.09\.2026/)).toBeVisible()
    })

    it('makes „Neu verbinden“ the action asked for while a consent ends or has ended', async () => {
      serve({
        accounts: [
          account({ profileId: 'ok', profileName: 'Zugang ok' }),
          account({ profileId: 'expired', profileName: 'Zugang abgelaufen', state: 'EXPIRED' }),
        ],
        connectable: [],
        missingAccess: MISSING,
      })
      renderTab()

      expect(
        await screen.findByRole('button', { name: 'Konto neu verbinden: Zugang abgelaufen' }),
      ).toHaveClass('MuiButton-outlined')
      expect(screen.getByRole('button', { name: 'Konto neu verbinden: Zugang ok' })).toHaveClass(
        'MuiButton-text',
      )
    })

    it('offers the private library after connecting, with this account preselected', async () => {
      capabilities(['CREATE_CONNECTOR_LIBRARY'])
      serveOpenDesk()
      const user = userEvent.setup()
      renderTab()

      await connectOpenDesk(user)
      const hint = await screen.findByTestId('connected-account-hint')
      expect(hint).toHaveTextContent(
        'Ihr Konto ist mit „Zugang openDesk“ verbunden. Jetzt eine private Bibliothek damit anlegen?',
      )
      // the button that started it has left its list; the hint takes the focus
      await waitFor(() => expect(hint).toHaveFocus())

      await user.click(within(hint).getByRole('link', { name: 'Bibliothek anlegen' }))
      expect(await screen.findByText('Assistent: opendesk (NEXTCLOUD)')).toBeInTheDocument()
    })

    it('lets the hint go with „Später“', async () => {
      capabilities(['CREATE_CONNECTOR_LIBRARY'])
      serveOpenDesk()
      const user = userEvent.setup()
      renderTab()

      await connectOpenDesk(user)
      const hint = await screen.findByTestId('connected-account-hint')
      await user.click(within(hint).getByRole('button', { name: 'Später' }))
      expect(screen.queryByTestId('connected-account-hint')).not.toBeInTheDocument()
    })

    it('offers no library without the right to create one', async () => {
      capabilities([])
      serveOpenDesk()
      const user = userEvent.setup()
      renderTab()

      await connectOpenDesk(user)
      const hint = await screen.findByTestId('connected-account-hint')
      await waitFor(() =>
        expect(
          within(hint).queryByRole('link', { name: 'Bibliothek anlegen' }),
        ).not.toBeInTheDocument(),
      )
      expect(hint).toHaveTextContent('Ihr Konto ist mit „Zugang openDesk“ verbunden.')
      expect(hint).not.toHaveTextContent('private Bibliothek')
    })

    it('shows the hint for the account the provider returned with', async () => {
      capabilities(['CREATE_CONNECTOR_LIBRARY'])
      serve({
        accounts: [account({ profileId: 'dropbox', profileName: 'Zugang Dropbox' })],
        connectable: [],
        missingAccess: MISSING,
      })
      renderTab({
        connectedAccount: {
          profileId: 'dropbox',
          profileName: 'Zugang Dropbox',
          sourceType: 'DROPBOX',
        },
      })

      expect(await screen.findByTestId('connected-account-hint')).toHaveTextContent(
        'Ihr Konto ist mit „Zugang Dropbox“ verbunden.',
      )
    })
  })
})
