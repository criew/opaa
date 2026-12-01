import { http, HttpResponse } from 'msw'
import {
  mockAuthConfig,
  mockLocalAccount,
  mockLocalTokenResponse,
  mockQuickTourHintDone,
  mockTips,
  mockUser,
} from './authFixtures'
import { isMockInstallationPending } from '@/features/installation/mocks/installationFixtures'
import { currentMockProfile, mockProfileUser } from './mockProfile'

/** The auth configuration of the `signed-out` profile: every way to sign in is on offer. */
const SIGNED_OUT_CONFIG = {
  mode: 'oidc' as const,
  providers: [
    {
      id: '00000000-0000-4000-8000-0000000000a1',
      displayName: 'Stadtverwaltung (Keycloak)',
      issuerUri: 'https://login.stadt.example/realms/stadt',
      clientId: 'opaa',
      isDefault: true,
      sortOrder: 0,
    },
    {
      id: '00000000-0000-4000-8000-0000000000a2',
      displayName: 'Partnerportal',
      issuerUri: 'https://portal.partner.example',
      clientId: 'opaa',
      isDefault: false,
      sortOrder: 1,
    },
  ],
  localAccounts: {
    enabled: true,
    selfRegistrationEnabled: true,
    passwordResetEnabled: true,
    passwordMinLength: 12,
  },
}

export const authHandlers = [
  http.get('/api/v1/auth/config', () => {
    return HttpResponse.json({
      ...mockAuthConfig,
      ...(currentMockProfile() === 'signed-out' ? SIGNED_OUT_CONFIG : {}),
      installationPending: isMockInstallationPending(),
    })
  }),

  // ADR-0033: the local sign-in of the mocks knows exactly one account. Every refusal is the same
  // answer, as the backend's is - unknown address and wrong password are indistinguishable.
  http.post('/api/v1/auth/local/login', async ({ request }) => {
    const body = (await request.json()) as { email?: string; password?: string }
    if (
      body.email?.trim().toLowerCase() !== mockLocalAccount.email ||
      body.password !== mockLocalAccount.password
    ) {
      return HttpResponse.json(
        {
          error: 'Anmeldung fehlgeschlagen. Prüfen Sie E-Mail-Adresse und Passwort.',
          status: 401,
          timestamp: new Date().toISOString(),
        },
        { status: 401 },
      )
    }
    return HttpResponse.json(mockLocalTokenResponse, {
      headers: { 'Set-Cookie': 'XSRF-TOKEN=mock-csrf-token; Path=/' },
    })
  }),

  http.post('/api/v1/auth/local/refresh', () => HttpResponse.json(mockLocalTokenResponse)),

  http.post('/api/v1/auth/local/logout', () => new HttpResponse(null, { status: 204 })),

  http.post('/api/v1/auth/local/reauthenticate', async ({ request }) => {
    const body = (await request.json()) as { password?: string }
    if (body.password !== mockLocalAccount.password) {
      return HttpResponse.json(
        {
          error: 'Die Anmeldung ließ sich nicht bestätigen. Bitte prüfen Sie Ihr Passwort.',
          status: 400,
          timestamp: new Date().toISOString(),
          fieldErrors: [
            {
              field: 'password',
              code: 'NOT_CONFIRMED',
              message: 'Die Anmeldung ließ sich nicht bestätigen. Bitte prüfen Sie Ihr Passwort.',
            },
          ],
        },
        { status: 400 },
      )
    }
    return HttpResponse.json({ ...mockLocalTokenResponse, accessToken: 'mock-recent-login-token' })
  }),

  http.post('/api/v1/auth/local/change-password', async ({ request }) => {
    const body = (await request.json()) as { currentPassword?: string; newPassword?: string }
    if (body.currentPassword !== mockLocalAccount.password) {
      return HttpResponse.json(
        {
          error: 'Das aktuelle Passwort ist nicht korrekt.',
          status: 400,
          timestamp: new Date().toISOString(),
          fieldErrors: [
            {
              field: 'currentPassword',
              code: 'WRONG_PASSWORD',
              message: 'Das aktuelle Passwort ist nicht korrekt.',
            },
          ],
        },
        { status: 400 },
      )
    }
    if ((body.newPassword ?? '').length < (mockAuthConfig.localAccounts?.passwordMinLength ?? 12)) {
      return HttpResponse.json(
        {
          error: 'Das Passwort erfüllt die Vorgaben nicht.',
          status: 400,
          timestamp: new Date().toISOString(),
          fieldErrors: [{ field: 'newPassword', code: 'TOO_SHORT', message: 'Passwort zu kurz' }],
        },
        { status: 400 },
      )
    }
    return HttpResponse.json({ ...mockLocalTokenResponse, passwordChangeRequired: false })
  }),

  // The signed-out profile knows nobody until a sign-in presents its token; then it is the
  // regular fixture user, so the way from the sign-in page into the app can be walked.
  http.get('/api/v1/auth/me', ({ request }) => {
    const user = mockProfileUser(currentMockProfile(), mockUser)
    const markers = {
      quickTourHintDone: mockQuickTourHintDone,
      tipsEnabled: mockTips.enabled,
      seenTips: mockTips.seen,
    }
    if (user) return HttpResponse.json({ ...user, ...markers })
    return request.headers.has('Authorization')
      ? HttpResponse.json({ ...mockUser, ...markers })
      : new HttpResponse(null, { status: 401 })
  }),
]
