import { useRef, useState } from 'react'
import Typography from '@mui/material/Typography'
import AuthLayout from '../components/AuthLayout'
import AuthForm from '../components/AuthForm'
import SignInLink from '../components/SignInLink'
import AuthLoading from '../components/AuthLoading'
import AuthNotice from '../components/AuthNotice'
import NewPasswordField from '../components/NewPasswordField'
import SecretField from '@/shared/ui/form/SecretField'
import FormField from '@/shared/ui/form/FormField'
import { useLinkToken } from '../hooks/useLinkToken'
import { useSelfServiceSubmit } from '../hooks/useSelfServiceSubmit'
import { confirmRegistration } from '../api/selfServiceApi'
import { useAuthStore } from '@/shared/session/authStore'
import {
  EMAIL_VERIFIED_MESSAGE,
  LINK_INVALID_MESSAGE,
  passwordPolicyText,
} from '@/shared/session/authMessages'
import { fontSize } from '@/shared/theme/tokens'

const HEADING = 'Passwort festlegen'
const MISMATCH_MESSAGE = 'Die beiden Eingaben stimmen nicht überein.'
/** The fields this form can show an error at, in the order the focus walks them. */
const FIELDS = ['displayName', 'newPassword', 'repeatedPassword'] as const
/** During a rolling update the call reports FlowUnavailableError; the link is untouched. */
const NOT_YET_AVAILABLE_MESSAGE =
  'Die Bestätigung ist gerade nicht möglich. Ihr Link ist dadurch nicht verbraucht — versuchen Sie es in einigen Minuten erneut.'

/**
 * The page behind a self-registration's verification link (ADR-0033, E. 11): one request confirms
 * the address and sets name and password, so only the mailbox holder chooses them. Opening the link
 * sends nothing; a refused password leaves it open. Independent of the self-service switches.
 */
export default function VerifyEmailPage() {
  // Removes the token from the address bar before any request (see useLinkToken).
  const token = useLinkToken()
  const isLoading = useAuthStore((s) => s.isLoading)
  const minLength = useAuthStore((s) => s.localAccounts.passwordMinLength)
  const sessionKind = useAuthStore((s) => s.sessionKind)
  const expireSession = useAuthStore((s) => s.expireSession)

  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [repeated, setRepeated] = useState('')
  const [done, setDone] = useState(false)
  const [linkInvalid, setLinkInvalid] = useState(false)
  const displayNameRef = useRef<HTMLInputElement>(null)
  const newPasswordRef = useRef<HTMLInputElement>(null)
  const repeatedRef = useRef<HTMLInputElement>(null)
  // A refused rate limit leaves the link untouched - the form stays, with the wait.
  const { fieldErrors, formError, busy, alertRef, submit } = useSelfServiceSubmit(
    FIELDS,
    { displayName: displayNameRef, newPassword: newPasswordRef, repeatedPassword: repeatedRef },
    minLength,
    {
      flowUnavailableMessage: NOT_YET_AVAILABLE_MESSAGE,
      onLinkInvalid: () => setLinkInvalid(true),
    },
  )

  async function confirmAddress() {
    await confirmRegistration(token, displayName.trim(), password)
    // The backend ended every session of the account; drop a local one held by this tab.
    if (sessionKind === 'local') expireSession('session_revoked:password_changed')
    setDone(true)
  }

  if (done) {
    return (
      <AuthLayout>
        <AuthNotice heading={HEADING} severity="success" message={EMAIL_VERIFIED_MESSAGE}>
          <SignInLink />
        </AuthNotice>
      </AuthLayout>
    )
  }

  // A missing token and a refused one read the same: both mean "this link does not work".
  if (linkInvalid || token === '') {
    return (
      <AuthLayout>
        <AuthNotice
          heading={HEADING}
          severity="error"
          message={LINK_INVALID_MESSAGE}
          detail="Der Link gilt 24 Stunden und nur einmal. Ein erneutes Laden dieser Seite hilft nicht — öffnen Sie den Link aus der E-Mail noch einmal, oder registrieren Sie sich erneut, wenn er abgelaufen ist."
        >
          <SignInLink />
        </AuthNotice>
      </AuthLayout>
    )
  }

  // Never show the default policy while the configuration loads.
  if (isLoading) {
    return (
      <AuthLayout>
        <AuthLoading heading={HEADING} />
      </AuthLayout>
    )
  }

  return (
    <AuthForm
      heading={HEADING}
      formError={formError}
      alertRef={alertRef}
      titleId="verify-email-title"
      title="Zugang einrichten"
      intro="Mit Name und Passwort bestätigen Sie zugleich Ihre E-Mail-Adresse."
      onSubmit={(event) =>
        submit(
          event,
          confirmAddress,
          password !== repeated ? { repeatedPassword: MISMATCH_MESSAGE } : undefined,
        )
      }
      busy={busy}
      submitLabel={busy ? 'Wird gespeichert …' : 'Adresse bestätigen'}
    >
      <FormField
        id="verify-email-display-name"
        label="Name"
        inputRef={displayNameRef}
        size="small"
        autoComplete="name"
        value={displayName}
        onChange={(event) => setDisplayName(event.target.value)}
        disabled={busy}
        error={Boolean(fieldErrors.displayName)}
        helperText={fieldErrors.displayName}
      />
      <Typography sx={{ fontSize: fontSize.meta, color: 'text.secondary' }}>
        {passwordPolicyText(minLength)}
      </Typography>
      <NewPasswordField
        id="verify-email-new"
        label="Passwort"
        value={password}
        onChange={setPassword}
        minLength={minLength}
        disabled={busy}
        errorMessage={fieldErrors.newPassword}
        onGenerated={setRepeated}
        inputRef={newPasswordRef}
      />
      <SecretField
        id="verify-email-repeat"
        label="Passwort wiederholen"
        toggleName="Wiederholung"
        value={repeated}
        onChange={setRepeated}
        autoComplete="new-password"
        disabled={busy}
        error={fieldErrors.repeatedPassword}
        inputRef={repeatedRef}
      />
    </AuthForm>
  )
}
