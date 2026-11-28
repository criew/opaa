import { useRef, useState } from 'react'
import { Navigate } from 'react-router'
import AuthLayout from '../components/AuthLayout'
import AuthForm from '../components/AuthForm'
import SignInLink from '../components/SignInLink'
import AuthLoading from '../components/AuthLoading'
import AuthNotice from '../components/AuthNotice'
import FormField from '@/shared/ui/form/FormField'
import { useSelfServiceSubmit } from '../hooks/useSelfServiceSubmit'
import { forgotPassword } from '../api/selfServiceApi'
import { useAuthStore } from '@/shared/session/authStore'
import { LOGIN_ROUTE } from '@/shared/routes'
import { MAIL_SENT_MESSAGE } from '@/shared/session/authMessages'

const HEADING = 'Passwort vergessen'
/** The one field this form can show an error at. */
const FIELDS = ['email'] as const

/**
 * Asks for a password-reset link. The acknowledgement is the same with or without an account
 * (ADR-0033, Entscheidung 11). Where the flow is not offered, the page redirects.
 */
export default function ForgotPasswordPage() {
  const isLoading = useAuthStore((s) => s.isLoading)
  const minLength = useAuthStore((s) => s.localAccounts.passwordMinLength)
  const enabled = useAuthStore((s) => s.localAccounts.passwordResetEnabled)

  const [email, setEmail] = useState('')
  const [done, setDone] = useState(false)
  const emailRef = useRef<HTMLInputElement>(null)
  const { fieldErrors, formError, busy, alertRef, submit } = useSelfServiceSubmit(
    FIELDS,
    { email: emailRef },
    minLength,
  )

  // Nothing is decided while the configuration loads, or a reload would bounce to the sign-in.
  if (isLoading) {
    return (
      <AuthLayout>
        <AuthLoading heading={HEADING} />
      </AuthLayout>
    )
  }
  if (!enabled) return <Navigate to={LOGIN_ROUTE} replace />

  if (done) {
    return (
      <AuthLayout>
        <AuthNotice
          heading={HEADING}
          severity="success"
          message={MAIL_SENT_MESSAGE}
          detail="Bitte prüfen Sie Ihr Postfach. Der Link in der E-Mail gilt nur begrenzte Zeit; ein neuer Link macht einen älteren ungültig."
        >
          <SignInLink />
        </AuthNotice>
      </AuthLayout>
    )
  }

  return (
    <AuthForm
      heading={HEADING}
      formError={formError}
      alertRef={alertRef}
      titleId="forgot-password-title"
      title="Link anfordern"
      intro="Geben Sie die E-Mail-Adresse Ihres Kontos an. Wir schicken Ihnen einen Link, mit dem Sie ein neues Passwort festlegen können."
      onSubmit={(event) =>
        submit(event, async () => {
          await forgotPassword(email.trim())
          setDone(true)
        })
      }
      busy={busy}
      submitLabel={busy ? 'Wird gesendet …' : 'Link anfordern'}
    >
      <FormField
        id="forgot-password-email"
        label="E-Mail-Adresse"
        inputRef={emailRef}
        type="email"
        size="small"
        autoComplete="username"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        disabled={busy}
        error={Boolean(fieldErrors.email)}
        helperText={fieldErrors.email}
      />
    </AuthForm>
  )
}
