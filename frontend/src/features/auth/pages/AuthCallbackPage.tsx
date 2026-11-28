import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import Button from '@mui/material/Button'
import AuthLayout from '../components/AuthLayout'
import AuthLoading from '../components/AuthLoading'
import AuthNotice from '../components/AuthNotice'
import { useAuthStore } from '@/shared/session/authStore'
import { isHandoverInFlight } from '@/shared/session/handoverFlow'
import { AFTER_SIGN_IN_ROUTE, HANDOVER_ROUTE, LOGIN_ROUTE } from '@/shared/routes'

const HEADING = 'Anmeldung'

export default function AuthCallbackPage() {
  const handleOidcCallback = useAuthStore((s) => s.handleOidcCallback)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const isLoading = useAuthStore((s) => s.isLoading)
  const mode = useAuthStore((s) => s.mode)
  const error = useAuthStore((s) => s.error)
  const navigate = useNavigate()
  const [callbackFailed, setCallbackFailed] = useState(false)
  // Read once at mount: a failing callback clears the in-flight flag before it reports, and a
  // handover that failed must keep its error here instead of falling back to the chat page.
  const [handoverCallback] = useState(isHandoverInFlight)

  // initialize() already activated the provider this tab started at (ADR-0025). A handover
  // callback returns to its page, which redeems the provider token without a session; a new
  // session goes to the route the sign-in was started for (already checked to be same-origin).
  useEffect(() => {
    if (!isLoading && mode === 'oidc') {
      void handleOidcCallback().then((outcome) => {
        if (outcome.kind === 'handover') {
          navigate(HANDOVER_ROUTE, { replace: true })
        } else if (outcome.kind === 'session') {
          navigate(outcome.returnTo, { replace: true })
        } else if (outcome.kind === 'silent-refused') {
          // The provider declined the automatic attempt: show the sign-in page, with `replace` so
          // "back" cannot repeat the redirect, and keep the requested route.
          navigate(LOGIN_ROUTE, { replace: true, state: { from: outcome.returnTo } })
        } else {
          setCallbackFailed(true)
        }
      })
    }
  }, [isLoading, mode, handleOidcCallback, navigate])

  useEffect(() => {
    // An existing session waits for the callback: a handover owns it until its page ran, and a
    // successful callback picks the route. Only a failed one falls back to the chat page.
    const callbackSettled = mode !== 'oidc' || callbackFailed
    if (isAuthenticated && callbackSettled && !handoverCallback && !isHandoverInFlight()) {
      navigate(AFTER_SIGN_IN_ROUTE, { replace: true })
    }
  }, [isAuthenticated, mode, callbackFailed, handoverCallback, navigate])

  return (
    <AuthLayout>
      {error ? (
        <AuthNotice heading={HEADING} severity="error" message={error}>
          <Button variant="outlined" onClick={() => navigate(LOGIN_ROUTE, { replace: true })}>
            Zur Anmeldung
          </Button>
        </AuthNotice>
      ) : (
        <AuthLoading heading={HEADING} message="Anmeldung wird abgeschlossen …" />
      )}
    </AuthLayout>
  )
}
