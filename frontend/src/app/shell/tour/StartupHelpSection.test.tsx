import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '@/test/server'
import { renderWithProviders, setMockAuthState } from '@/test/test-utils'
import { useAuthStore } from '@/shared/session/authStore'
import type { AuthUser } from '@/shared/session/types'
import { useQuickTourStore } from './quickTourStore'
import StartupHelpSection from './StartupHelpSection'

const USER: AuthUser = {
  id: 'user-1',
  email: null,
  displayName: 'E. Muster',
  systemRole: 'USER',
  quickTourHintDone: true,
  tipsEnabled: true,
  seenTips: ['CATALOG'],
}

function signIn(user: Partial<AuthUser> = {}, quickTour = true) {
  setMockAuthState({ features: { quickTour } })
  useAuthStore.setState({ user: { ...USER, ...user } })
}

function recordRequests(): string[] {
  const seen: string[] = []
  server.events.on('request:start', async ({ request }) => {
    if (request.method === 'GET') return
    const body = await request.clone().text()
    seen.push(`${request.method} ${new URL(request.url).pathname} ${body}`.trim())
  })
  return seen
}

describe('"Hilfe beim Einstieg" in the settings', () => {
  beforeEach(() => useQuickTourStore.getState().reset())
  afterEach(() => server.events.removeAllListeners())

  it('switches the tips off and on for the own account', async () => {
    const user = userEvent.setup()
    const requests = recordRequests()
    signIn()
    renderWithProviders(<StartupHelpSection />, { withRouter: true, initialRoute: '/settings' })

    expect(screen.getByRole('heading', { name: 'Hilfe beim Einstieg' })).toBeInTheDocument()
    const toggle = screen.getByRole('switch', { name: 'Tipps anzeigen' })
    expect(toggle).toBeChecked()

    await user.click(toggle)
    expect(toggle).not.toBeChecked()
    await user.click(toggle)
    expect(toggle).toBeChecked()

    await waitFor(() =>
      expect(requests).toEqual([
        'PUT /api/v1/me/tips {"enabled":false}',
        'PUT /api/v1/me/tips {"enabled":true}',
      ]),
    )
  })

  it('puts the switch back and says so when saving fails', async () => {
    server.use(http.put('/api/v1/me/tips', () => HttpResponse.json({}, { status: 500 })))
    const user = userEvent.setup()
    signIn()
    renderWithProviders(<StartupHelpSection />, { withRouter: true })

    await user.click(screen.getByRole('switch', { name: 'Tipps anzeigen' }))

    expect(
      await screen.findByText('Die Einstellung „Tipps anzeigen“ konnte nicht gespeichert werden.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Tipps anzeigen' })).toBeChecked()
  })

  it('"Tipps zurücksetzen" forgets the seen tips', async () => {
    const user = userEvent.setup()
    const requests = recordRequests()
    signIn()
    renderWithProviders(<StartupHelpSection />, { withRouter: true })

    await user.click(screen.getByRole('button', { name: 'Tipps zurücksetzen' }))

    expect(await screen.findByText('Alle Tipps erscheinen wieder.')).toBeInTheDocument()
    expect(requests).toEqual(['DELETE /api/v1/me/tips/seen'])
    expect(useAuthStore.getState().user?.seenTips).toEqual([])
    expect(screen.getByRole('button', { name: 'Tipps zurücksetzen' })).toBeDisabled()
  })

  it('"Rundgang starten" opens the tour', async () => {
    const user = userEvent.setup()
    signIn()
    renderWithProviders(<StartupHelpSection />, { withRouter: true, initialRoute: '/settings' })

    await user.click(screen.getByRole('button', { name: 'Rundgang starten' }))

    expect(useQuickTourStore.getState().open).toBe(true)
  })

  it('offers only the tour with a backend that knows no tips', () => {
    signIn({ tipsEnabled: undefined, seenTips: undefined })
    renderWithProviders(<StartupHelpSection />, { withRouter: true })

    expect(screen.getByRole('button', { name: 'Rundgang starten' })).toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tipps zurücksetzen' })).not.toBeInTheDocument()
  })

  it('is absent while the quick tour is switched off', () => {
    signIn({}, false)
    renderWithProviders(<StartupHelpSection />, { withRouter: true })

    expect(screen.queryByRole('heading', { name: 'Hilfe beim Einstieg' })).not.toBeInTheDocument()
  })
})
