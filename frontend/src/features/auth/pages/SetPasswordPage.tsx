import { useRef, useState } from 'react'
import AuthLayout from '../components/AuthLayout'
import AuthForm from '../components/AuthForm'
import SignInLink from '../components/SignInLink'
import AuthLoading from '../components/AuthLoading'
import AuthNotice from '../components/AuthNotice'
import NewPasswordField from '../components/NewPasswordField'
import SecretField from '@/shared/ui/form/SecretField'
import { TextLink } from '@/shared/ui/DetailSection'
import { useLinkToken } from '../hooks/useLinkToken'
import { useSelfServiceSubmit } from '../hooks/useSelfServiceSubmit'
import { setPassword } from '../api/selfServiceApi'
import { useAuthStore } from '@/shared/session/authStore'
import { FORGOT_PASSWORD_ROUTE } from '@/shared/routes'
import {
  LINK_INVALID_MESSAGE,
  PASSWORD_SET_MESSAGE,
  passwordPolicyText,
} from '@/shared/session/authMessages'

const HEADING = 'Passwort festlegen'
const MISMATCH_MESSAGE = 'Die beiden Eingaben stimmen nicht überein.'
/** The fields this form can show an error at, in the order the focus walks them. */
const FIELDS = ['newPassword', 'repeatedPassword'] as const

/**
 * Redeems the link of an invitation or of a password reset - one page for both, with a heading that
 * says neither (ADR-0033, Entscheidung 11): the backend treats the two purposes alike, and a
 * heading that guessed wrong would contradict the mail the person is holding. Reachable at all
 * times, even with the self-service switches off: a link an administrator handed out must not run
 * into a redirect.
 */
export default function SetPasswordPage() {
  // Reads the token and takes it out of the address bar at once, before any request of this page
  // can carry it in a referrer. A reload therefore has no token any more and reads as an invalid
  // link - see useLinkToken for why that is the cheaper consequence.
  const token = useLinkToken()
  const isLoading = useAuthStore((s) => s.isLoading)
  const minLength = useAuthStore((s) => s.localAccounts.passwordMinLength)
  const passwordResetEnabled = useAuthStore((s) => s.localAccounts.passwordResetEnabled)
  const sessionKind = useAuthStore((s) => s.sessionKind)
  const expireSession = useAuthStore((s) => s.expireSession)

  const [password, setPasswordValue] = useState('')
  const [repeated, setRepeated] = useState('')
  const [done, setDone] = useState(false)
  const [linkInvalid, setLinkInvalid] = useState(false)
  const newPasswordRef = useRef<HTMLInputElement>(null)
  const repeatedRef = useRef<HTMLInputElement>(null)
  const { fieldErrors, formError, busy, alertRef, submit } = useSelfServiceSubmit(
    FIELDS,
    { newPassword: newPasswordRef, repeatedPassword: repeatedRef },
    minLength,
    { onLinkInvalid: () => setLinkInvalid(true) },
  )

  async function redeem() {
    await setPassword(token, password)
    // The backend revoked every session of the account when it accepted the link. A tab that
    // still held a local one would otherwise follow "Zur Anmeldung" into the application with a
    // dead token; ending it here makes the link land on the sign-in page, with the reason.
    if (sessionKind === 'local') expireSession('session_revoked:password_changed')
    setDone(true)
  }

  if (done) {
    return (
      <AuthLayout>
        <AuthNotice heading={HEADING} severity="success" message={PASSWORD_SET_MESSAGE}>
          <SignInLink />
        </AuthNotice>
      </AuthLayout>
    )
  }

  // Both branches below read the configuration: the policy the form shows, and whether there is a
  // self-service way to a new link. Neither may be answered from the switched-off default while
  // the configuration is still on its way.
  if (isLoading) {
    return (
      <AuthLayout>
        <AuthLoading heading={HEADING} />
      </AuthLayout>
    )
  }

  // A missing token and a refused one read the same: both mean "this link does not work", and a
  // person who opened a truncated link is in exactly the same position as one with an expired one.
  if (linkInvalid || token === '') {
    return (
      <AuthLayout>
        <AuthNotice
          heading={HEADING}
          severity="error"
          message={LINK_INVALID_MESSAGE}
          detail={
            passwordResetEnabled
              ? 'Fordern Sie einen neuen Link an, oder wenden Sie sich an Ihre Systemverwaltung. Ein erneutes Laden dieser Seite hilft nicht — öffnen Sie den Link aus der E-Mail noch einmal.'
              : 'Bitte wenden Sie sich an Ihre Systemverwaltung; sie kann Ihnen einen neuen Link schicken. Ein erneutes Laden dieser Seite hilft nicht — öffnen Sie den Link aus der E-Mail noch einmal.'
          }
        >
          {passwordResetEnabled ? (
            <TextLink to={FORGOT_PASSWORD_ROUTE}>Neuen Link anfordern</TextLink>
          ) : (
            <SignInLink />
          )}
        </AuthNotice>
      </AuthLayout>
    )
  }

  return (
    <AuthForm
      heading={HEADING}
      formError={formError}
      alertRef={alertRef}
      titleId="set-password-title"
      title="Neues Passwort wählen"
      intro={passwordPolicyText(minLength)}
      onSubmit={(event) =>
        submit(
          event,
          redeem,
          password !== repeated ? { repeatedPassword: MISMATCH_MESSAGE } : undefined,
        )
      }
      busy={busy}
      submitLabel="Passwort festlegen"
      busyLabel="Wird gespeichert …"
    >
      <NewPasswordField
        id="set-password-new"
        label="Neues Passwort"
        value={password}
        onChange={setPasswordValue}
        minLength={minLength}
        disabled={busy}
        errorMessage={fieldErrors.newPassword}
        onGenerated={setRepeated}
        inputRef={newPasswordRef}
      />
      <SecretField
        id="set-password-repeat"
        label="Neues Passwort wiederholen"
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
