import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { Navigate, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { server } from '@/test/server'
import { leaveFor } from '@/shared/api/leaveApp'
import { renderWithProviders, setMockAuthState } from '@/test/test-utils'
import type {
  ConnectableProfile,
  ConnectedAccount,
  ConnectedAccountConnectRequest,
  ConnectionAuthorizationStartRequest,
  ConnectionProfileOption,
} from '@/shared/api/types'
import type { NewPrivateLibraryState } from '@/shared/routes'
import { scheduleValuesFrom } from '../utils/librarySchedule'
import { readConsentIntent, rememberConsentIntent } from '../components/sourceConsent'
import { mockSourceTypes } from '../mocks/libraryFixtures'
import LibraryCreatePage from './LibraryCreatePage'

vi.mock('@/shared/api/leaveApp', () => ({ leaveFor: vi.fn() }))

type User = ReturnType<typeof userEvent.setup>

const ME = '/api/v1/me/connected-accounts'

const SECRET_FORM_PROFILE: ConnectableProfile = {
  profileId: 'profile-opendesk',
  name: 'Zugang openDesk',
  sourceType: 'NEXTCLOUD',
  authMethod: 'PERSONAL_SECRET',
  secretForm: 'TOKEN',
}

const PROVIDER_PROFILE: ConnectableProfile = {
  profileId: 'profile-cloud',
  name: 'Cloud Personen',
  sourceType: 'NEXTCLOUD',
  authMethod: 'OAUTH',
  secretForm: null,
}

/** The option the server lists once the caller's account on `profile` is connected. */
function ownOption(profile: ConnectableProfile): ConnectionProfileOption {
  return {
    id: profile.profileId,
    name: profile.name,
    sourceType: 'NEXTCLOUD',
    serverUrl: 'https://files.opendesk.example',
    authMethod: profile.authMethod,
    ownership: 'PERSON',
    ownAccount: true,
  }
}

function connectedAccount(profile: ConnectableProfile): ConnectedAccount {
  return {
    profileId: profile.profileId,
    profileName: profile.name,
    sourceType: 'NEXTCLOUD',
    authMethod: profile.authMethod,
    secretForm: profile.secretForm,
    state: 'CONNECTED',
    accountLabel: null,
    released: true,
    reconnectable: true,
    notice: null,
    responsible: null,
    connectedAt: '2026-12-01T08:00:00Z',
    reconnectedAt: null,
    usedBy: [],
  }
}

function renderWizard(start?: NewPrivateLibraryState) {
  return renderWithProviders(
    <Routes>
      <Route path="/" element={<Navigate to="/libraries/new" state={start ?? null} />} />
      <Route path="/libraries/new" element={<LibraryCreatePage />} />
    </Routes>,
    { withRouter: true },
  )
}

function next(user: User) {
  return user.click(screen.getByRole('button', { name: 'Weiter' }))
}

/** Chooses Nextcloud, names it and goes on to „Quelle“. */
async function toSource(user: User) {
  await user.click(await screen.findByRole('radio', { name: /Nextcloud/ }))
  await next(user)
  await user.type(screen.getByLabelText(/^Name/), 'Meine Ablage')
  await next(user)
}

describe('LibraryCreatePage - Konto im Assistenten verbinden', () => {
  let connected: string[] = []
  let sent: ConnectedAccountConnectRequest[] = []
  let started: ConnectionAuthorizationStartRequest[] = []

  /** Serves the profiles to connect and the options, which follow what is connected meanwhile. */
  function serveProfiles(profiles: ConnectableProfile[]) {
    server.use(
      http.get(ME, () =>
        HttpResponse.json({
          accounts: [],
          connectable: profiles.filter((profile) => !connected.includes(profile.profileId)),
          missingAccess: { text: '', responsible: 'Systemverwaltung' },
        }),
      ),
      http.get('/api/v1/connection-profiles', () =>
        HttpResponse.json(
          profiles
            .filter((profile) => connected.includes(profile.profileId))
            .map((profile) => ownOption(profile)),
        ),
      ),
    )
  }

  beforeEach(() => {
    setMockAuthState()
    sessionStorage.clear()
    vi.mocked(leaveFor).mockReset()
    connected = []
    sent = []
    started = []
    server.use(
      http.put(`${ME}/:profileId`, async ({ request, params }) => {
        sent.push((await request.json()) as ConnectedAccountConnectRequest)
        const profileId = String(params.profileId)
        connected.push(profileId)
        return HttpResponse.json(connectedAccount(SECRET_FORM_PROFILE))
      }),
      http.post('/api/v1/connections/authorizations', async ({ request }) => {
        started.push((await request.json()) as ConnectionAuthorizationStartRequest)
        return HttpResponse.json({
          authorizationUrl: 'https://provider.example/authorize?state=a',
          expiresAt: '2026-12-01T09:10:00Z',
        })
      }),
    )
  })

  it('connects the own account in place, and the private way is usable from then on', async () => {
    serveProfiles([SECRET_FORM_PROFILE])
    const user = userEvent.setup()
    renderWizard()
    await toSource(user)

    const way = await screen.findByRole('radio', { name: /Zugang openDesk · privat/ })
    expect(way).toHaveAccessibleName(/Ihr Konto ist noch nicht verbunden/)
    await user.click(way)

    const panel = await screen.findByRole('region', { name: 'Konto verbinden: Zugang openDesk' })
    // the source has nothing to sign in with yet
    expect(screen.queryByRole('button', { name: 'Verbindung testen' })).not.toBeInTheDocument()
    await next(user)
    expect(await screen.findByText('Bitte verbinden Sie zuerst Ihr Konto.')).toBeVisible()

    await user.click(within(panel).getByLabelText(/App-Passwort oder Token/))
    await user.paste('geheim-123')
    await user.click(within(panel).getByRole('button', { name: 'Prüfen und verbinden' }))

    await waitFor(() =>
      expect(
        screen.queryByRole('region', { name: 'Konto verbinden: Zugang openDesk' }),
      ).not.toBeInTheDocument(),
    )
    expect(sent).toEqual([{ username: null, secret: 'geheim-123' }])
    const usable = await screen.findByRole('radio', { name: /Zugang openDesk · privat/ })
    expect(usable).toBeChecked()
    expect(usable).toHaveAccessibleName(/nur für Sie, später nicht änderbar/)
    expect(screen.queryByDisplayValue('geheim-123')).not.toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Verbindung testen' })).toBeInTheDocument()
  }, 30000)

  // regression guard for #3958: a person-only profile without an account makes no type creatable
  describe('when only an account still to connect leads to the source type', () => {
    /** Nextcloud without an own way; with `alone`, no other connector type has one either. */
    function serveTypesWithoutOwnWay(alone = false) {
      server.use(
        http.get('/api/v1/source-types', () =>
          HttpResponse.json(
            mockSourceTypes.map((type) =>
              alone && type.type !== 'NEXTCLOUD' && !type.uploads
                ? { ...type, creatable: false, creatableWithOwnAddress: false }
                : type.type === 'NEXTCLOUD'
                  ? {
                      ...type,
                      profileSupport: 'REQUIRED',
                      profileRequired: true,
                      creatable: false,
                      creatableWithOwnAddress: false,
                      creationNotice: 'Für Nextcloud gibt es keinen freigegebenen Zugang.',
                    }
                  : type,
            ),
          ),
        ),
      )
    }

    it('offers the type and connects the account in step „Quelle“', async () => {
      serveTypesWithoutOwnWay()
      serveProfiles([SECRET_FORM_PROFILE])
      const user = userEvent.setup()
      renderWizard()
      await toSource(user)

      const way = await screen.findByRole('radio', { name: /Zugang openDesk · privat/ })
      expect(way).toHaveAccessibleName(/Ihr Konto ist noch nicht verbunden/)
      await user.click(way)
      expect(
        await screen.findByRole('region', { name: 'Konto verbinden: Zugang openDesk' }),
      ).toBeVisible()
    }, 30000)

    it('offers no tile for the type without a profile to connect', async () => {
      serveTypesWithoutOwnWay()
      serveProfiles([])
      let answered = 0
      server.events.on('response:mocked', ({ request }) => {
        if (new URL(request.url).pathname === ME) answered += 1
      })
      renderWizard()

      await waitFor(() => expect(answered).toBeGreaterThan(0))
      expect(await screen.findByRole('radio', { name: /OneDrive/ })).toBeVisible()
      expect(screen.queryByRole('radio', { name: /Nextcloud/ })).not.toBeInTheDocument()
      server.events.removeAllListeners('response:mocked')
    })

    it('waits for the profiles to connect before it judges what is creatable', async () => {
      serveTypesWithoutOwnWay(true)
      server.use(
        http.get('/api/v1/me/capabilities', () =>
          HttpResponse.json({ capabilities: ['CREATE_CONNECTOR_LIBRARY'] }),
        ),
      )
      let answer = () => {}
      const answered = new Promise<void>((resolve) => {
        answer = resolve
      })
      server.use(
        http.get(ME, async () => {
          await answered
          return HttpResponse.json({
            accounts: [],
            connectable: [SECRET_FORM_PROFILE],
            missingAccess: { text: '', responsible: 'Systemverwaltung' },
          })
        }),
      )
      renderWizard()

      // only the account to connect leads to a library here; until it is known nothing is judged
      await new Promise((resolve) => setTimeout(resolve, 100))
      expect(
        screen.queryByText(/Sie dürfen derzeit keine Bibliothek anlegen/),
      ).not.toBeInTheDocument()
      expect(screen.queryByRole('radio')).not.toBeInTheDocument()

      answer()
      expect(await screen.findByRole('radio', { name: /Nextcloud/ })).toBeVisible()
      expect(
        screen.queryByText(/Sie dürfen derzeit keine Bibliothek anlegen/),
      ).not.toBeInTheDocument()
    })
  })

  it('keeps the draft and leaves for the provider to connect the own account there', async () => {
    serveProfiles([PROVIDER_PROFILE])
    const user = userEvent.setup()
    renderWizard()
    await toSource(user)

    await user.click(await screen.findByRole('radio', { name: /Cloud Personen · privat/ }))
    await user.click(await screen.findByRole('button', { name: 'Beim Anbieter verbinden' }))

    await waitFor(() =>
      expect(leaveFor).toHaveBeenCalledWith('https://provider.example/authorize?state=a'),
    )
    expect(started).toEqual([{ profileId: PROVIDER_PROFILE.profileId, purpose: 'ACCOUNT' }])
    expect(readConsentIntent()).toEqual(
      expect.objectContaining({
        purpose: 'ACCOUNT_LIBRARY_NEW',
        profileId: PROVIDER_PROFILE.profileId,
        draft: expect.objectContaining({
          name: 'Meine Ablage',
          sourceType: 'NEXTCLOUD',
          chosenConnections: { NEXTCLOUD: `private:${PROVIDER_PROFILE.profileId}` },
        }),
      }),
    )
  }, 30000)

  it('returns from the provider into „Quelle“ with the entries kept and the account in use', async () => {
    connected = [PROVIDER_PROFILE.profileId]
    serveProfiles([PROVIDER_PROFILE])
    rememberConsentIntent({
      purpose: 'ACCOUNT_LIBRARY_NEW',
      profileId: PROVIDER_PROFILE.profileId,
      draft: {
        sourceType: 'NEXTCLOUD',
        chosenConnections: { NEXTCLOUD: `private:${PROVIDER_PROFILE.profileId}` },
        sourceValues: {},
        schedule: scheduleValuesFrom(null),
        startFirstRun: true,
        name: 'Meine Ablage',
        description: '',
        ownerType: 'USER',
        selectedGroup: null,
        pendingGrants: [],
        responsibleIsGroup: false,
      },
    })
    renderWizard()

    expect(await screen.findByRole('radio', { name: /Cloud Personen · privat/ })).toBeChecked()
    expect(screen.getByRole('heading', { level: 2, name: 'Quelle' })).toBeInTheDocument()
    // the wizard took the draft and forgot it
    expect(readConsentIntent()).toBeNull()
  }, 30000)

  it('starts on a private library of the account handed over from „Verbundene Konten“', async () => {
    connected = [SECRET_FORM_PROFILE.profileId]
    serveProfiles([SECRET_FORM_PROFILE])
    const user = userEvent.setup()
    renderWizard({
      privateAccount: { profileId: SECRET_FORM_PROFILE.profileId, sourceType: 'NEXTCLOUD' },
    })

    expect(await screen.findByRole('heading', { level: 2, name: 'Stammdaten' })).toBeInTheDocument()
    await user.type(screen.getByLabelText(/^Name/), 'Meine Ablage')
    await next(user)

    expect(await screen.findByRole('radio', { name: /Zugang openDesk · privat/ })).toBeChecked()
  }, 30000)
})
