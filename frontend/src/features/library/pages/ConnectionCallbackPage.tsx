import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import type {
  ConnectionAuthorizationCompleteRequest,
  ConnectionAuthorizationCompleteResponse,
} from '@/shared/api/types'
import { completeConnectionAuthorization, ConnectAccountError } from '@/features/connection'
import { useAuthStore } from '@/shared/session/authStore'
import { notify } from '@/shared/stores/notificationStore'
import PageHeading from '@/shared/ui/a11y/PageHeading'
import ReconnectSourceDialog from '../components/ReconnectSourceDialog'
import {
  attachPendingConnection,
  readConsentIntent,
  type SourceConsentIntent,
} from '../components/sourceConsent'
import { forgetConsentIntent } from '@/features/connection'
import { safeRedirectPath } from '@/shared/session/safeRedirectPath'
import {
  CONNECTED_ACCOUNTS_ROUTE,
  CONNECTION_CALLBACK_ROUTE,
  LOGIN_ROUTE,
  NEW_LIBRARY_ROUTE,
  type AccountConnectedState,
} from '@/shared/routes'
import { readingWidth } from '@/shared/theme/tokens'

const ACCOUNT_CHANGED = 'ACCOUNT_CHANGED'

/**
 * Completions under way, by state: a state is redeemed once per page load, also when React runs
 * the effect twice. A reload finds the address already cleaned and redeems nothing.
 */
const completions = new Map<string, Promise<ConnectionAuthorizationCompleteResponse>>()

function completeOnce(
  request: ConnectionAuthorizationCompleteRequest,
): Promise<ConnectionAuthorizationCompleteResponse> {
  const running = completions.get(request.state)
  if (running) return running
  const started = completeConnectionAuthorization(request)
  completions.set(request.state, started)
  return started
}

/**
 * What the provider sent back, read from the address once, `iss` (RFC 9207) unchanged for the
 * server to compare; `null` without a state.
 */
function readCallback(search: string): ConnectionAuthorizationCompleteRequest | null {
  const params = new URLSearchParams(search)
  const state = params.get('state')
  if (!state) return null
  return { state, code: params.get('code'), error: params.get('error'), iss: params.get('iss') }
}

function failureMessage(err: unknown): string {
  const status = err instanceof ConnectAccountError ? err.status : null
  const message = err instanceof Error && err.message ? err.message : null
  switch (status) {
    case 404:
      return (
        message ??
        'Diese Anmeldung beim Anbieter ist unbekannt, abgelaufen oder schon abgeschlossen. Bitte verbinden Sie erneut.'
      )
    case 409:
      return (
        message ??
        'Der Zugang wurde geändert, während Sie beim Anbieter waren. Bitte verbinden Sie erneut.'
      )
    default:
      return (
        message ?? 'Die Verbindung konnte nicht abgeschlossen werden. Es wurde nichts gespeichert.'
      )
  }
}

function libraryRoute(libraryId: string): string {
  return `/libraries/${libraryId}?tab=quelle`
}

/** Where the person goes on after the consent, and the message saying so. */
function afterCompletion(
  completed: ConnectionAuthorizationCompleteResponse,
  intent: SourceConsentIntent | null,
): {
  target: string
  message: string | null
  severity: 'success' | 'info'
  state?: AccountConnectedState
} {
  switch (completed.purpose) {
    case 'LIBRARY_NEW': {
      const pending = completed.pendingConnection
      const target = safeRedirectPath(completed.returnTo, NEW_LIBRARY_ROUTE)
      if (!pending || !attachPendingConnection(completed.profileId, pending)) {
        return {
          target,
          severity: 'info',
          message:
            'Die Zustimmung beim Anbieter ist erteilt, der begonnene Assistent wurde in diesem Fenster aber nicht gefunden. Bitte verbinden Sie die Quelle im Assistenten erneut; die nicht verwendete Zustimmung verfällt von selbst.',
        }
      }
      return {
        target,
        severity: 'success',
        // The wizard names the account in its own row; no popup on top.
        message: null,
      }
    }
    case 'LIBRARY_RECONNECT': {
      forgetConsentIntent()
      const fallback = completed.libraryId
        ? libraryRoute(completed.libraryId)
        : CONNECTED_ACCOUNTS_ROUTE
      const target = safeRedirectPath(completed.returnTo, fallback)
      return {
        target: target.includes('?') ? target : `${target}?tab=quelle`,
        message: 'Die Quelle der Bibliothek ist neu verbunden.',
        severity: 'success',
      }
    }
    case 'ACCOUNT':
    default: {
      const account = completed.account
      // Started in the wizard for a private library: back there, the draft waits.
      if (intent?.purpose === 'ACCOUNT_LIBRARY_NEW' && intent.profileId === completed.profileId) {
        return {
          target: NEW_LIBRARY_ROUTE,
          message: account
            ? `Ihr Konto ist mit „${account.profileName}“ verbunden.`
            : 'Die Verbindung ist hergestellt.',
          severity: 'success',
        }
      }
      // After a first connection „Verbundene Konten“ names the account itself and offers the
      // library it is for; a reconnection, or an account libraries already use, is only confirmed.
      const first = account != null && !account.reconnectedAt && account.usedBy.length === 0
      return {
        target: safeRedirectPath(completed.returnTo, CONNECTED_ACCOUNTS_ROUTE),
        message: first
          ? null
          : account
            ? `Ihr Konto ist mit „${account.profileName}“ verbunden.`
            : 'Die Verbindung ist hergestellt.',
        severity: 'success',
        state: first
          ? {
              connectedAccount: {
                profileId: account.profileId,
                profileName: account.profileName,
                sourceType: account.sourceType,
              },
            }
          : undefined,
      }
    }
  }
}

/** The way back from a failure: to the wizard or library that started the consent, if any. */
function wayBack(intent: SourceConsentIntent | null): { label: string; target: string } {
  if (intent?.purpose === 'LIBRARY_NEW' || intent?.purpose === 'ACCOUNT_LIBRARY_NEW') {
    return { label: 'Zurück zum Assistenten', target: NEW_LIBRARY_ROUTE }
  }
  if (intent?.purpose === 'LIBRARY_RECONNECT') {
    return { label: 'Zurück zur Bibliothek', target: libraryRoute(intent.libraryId) }
  }
  return { label: 'Zu den verbundenen Konten', target: CONNECTED_ACCOUNTS_ROUTE }
}

type Outcome =
  | { kind: 'pending' }
  | { kind: 'failed'; message: string; signIn?: boolean; accountChanged?: boolean }

/**
 * The return point of an OAuth consent (ADR-0025): hands state and code (or the error) once to the
 * server and goes where it says. The address is cleaned at once; the route is unprotected so no
 * sign-in redirect carries them. A source consent returns to the wizard or library that started it.
 */
export default function ConnectionCallbackPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const isLoading = useAuthStore((s) => s.isLoading)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const [request] = useState(() => readCallback(location.search))
  const [intent] = useState(readConsentIntent)
  const [result, setResult] = useState<Outcome>({ kind: 'pending' })
  const [accountChangeOpen, setAccountChangeOpen] = useState(false)

  // What fails before anything is sent follows from the page itself.
  const outcome: Outcome = isLoading
    ? { kind: 'pending' }
    : request === null
      ? {
          kind: 'failed',
          message:
            'Hier gibt es nichts abzuschließen: Die Rückmeldung des Anbieters fehlt oder wurde schon verarbeitet. Den Stand Ihrer Verbindungen sehen Sie unter „Verbundene Konten“.',
        }
      : !isAuthenticated
        ? {
            kind: 'failed',
            signIn: true,
            message:
              'Ihre Sitzung ist abgelaufen, deshalb konnte die Verbindung nicht abgeschlossen werden. Bitte melden Sie sich an und verbinden Sie das Konto erneut.',
          }
        : result

  useEffect(() => {
    if (location.search || location.hash) {
      navigate(CONNECTION_CALLBACK_ROUTE, { replace: true })
    }
  }, [location.search, location.hash, navigate])

  useEffect(() => {
    if (isLoading || request === null || !isAuthenticated) return
    let active = true
    completeOnce(request)
      .then((completed) => {
        if (!active) return
        const { target, message, severity, state } = afterCompletion(completed, intent)
        if (message) notify(message, severity)
        navigate(target, { replace: true, state })
      })
      .catch((err: unknown) => {
        if (!active) return
        setResult({
          kind: 'failed',
          message: failureMessage(err),
          accountChanged: err instanceof ConnectAccountError && err.code === ACCOUNT_CHANGED,
        })
      })
    return () => {
      active = false
    }
  }, [isLoading, isAuthenticated, request, navigate, intent])

  const back = wayBack(intent)
  const offersAccountChange =
    outcome.kind === 'failed' &&
    Boolean(outcome.accountChanged) &&
    intent?.purpose === 'LIBRARY_RECONNECT'

  function handleBack() {
    if (outcome.kind === 'failed' && outcome.signIn) {
      navigate(LOGIN_ROUTE, { replace: true, state: { from: CONNECTED_ACCOUNTS_ROUTE } })
      return
    }
    // The wizard reads its draft back; a library has nothing to return to.
    if (intent?.purpose === 'LIBRARY_RECONNECT') forgetConsentIntent()
    navigate(back.target, { replace: true })
  }

  return (
    <Box
      component="main"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: '100vh',
        gap: 2,
        p: 3,
      }}
    >
      <PageHeading
        title={
          intent && intent.purpose !== 'ACCOUNT_LIBRARY_NEW'
            ? 'Quelle verbinden'
            : 'Konto verbinden'
        }
      />
      {outcome.kind === 'pending' ? (
        <>
          <Typography role="status">Die Verbindung wird abgeschlossen …</Typography>
        </>
      ) : (
        <>
          <Alert
            severity={offersAccountChange ? 'warning' : 'error'}
            sx={{ maxWidth: readingWidth }}
          >
            {outcome.message}
          </Alert>
          <Stack direction="row" spacing={1}>
            {offersAccountChange && (
              <Button variant="contained" onClick={() => setAccountChangeOpen(true)}>
                Mit diesem Konto verbinden
              </Button>
            )}
            <Button variant="outlined" onClick={handleBack}>
              {outcome.signIn ? 'Zur Anmeldung' : back.label}
            </Button>
          </Stack>
          {offersAccountChange && intent?.purpose === 'LIBRARY_RECONNECT' && (
            <ReconnectSourceDialog
              // A fresh instance per opening asks for the confirmation anew.
              key={accountChangeOpen ? 'account-change-open' : 'account-change-closed'}
              open={accountChangeOpen}
              onClose={() => setAccountChangeOpen(false)}
              title="Quelle mit dem anderen Konto verbinden?"
              libraryId={intent.libraryId}
              profileId={intent.profileId}
              accountChange
            />
          )}
        </>
      )}
    </Box>
  )
}
