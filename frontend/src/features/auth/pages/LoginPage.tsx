import Alert from '@mui/material/Alert'
import AlertTitle from '@mui/material/AlertTitle'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Divider from '@mui/material/Divider'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import visuallyHidden from '@mui/utils/visuallyHidden'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import { useEffect } from 'react'
import { Navigate, useLocation } from 'react-router'
import type { SignInProvider } from '@/shared/session/types'
import ProviderMonogram from '@/shared/ui/ProviderMonogram'
import PageHeading from '@/shared/ui/a11y/PageHeading'
import { TextLink } from '@/shared/ui/DetailSection'
import AuthLayout from '../components/AuthLayout'
import LocalSignInForm from '../components/LocalSignInForm'
import SectionHead from '@/shared/ui/SectionHead'
import { LAST_PROVIDER_STORAGE_KEY, useAuthStore } from '@/shared/session/authStore'
import { usePageTitle } from '@/shared/hooks/usePageTitle'
import { SYSTEM_LOGIN_ROUTE } from '@/shared/routes'
import { redirectTargetOf } from '@/shared/session/safeRedirectPath'
import { fontFamily, fontSize, iconSize, radius } from '@/shared/theme/tokens'

function lastUsedProviderId(): string | null {
  try {
    return localStorage.getItem(LAST_PROVIDER_STORAGE_KEY)
  } catch {
    return null
  }
}

/** The host a person recognises their provider by; the raw value if the URI does not parse. */
function providerHost(issuerUri: string): string {
  try {
    return new URL(issuerUri).host
  } catch {
    return issuerUri
  }
}

interface ProviderChoiceProps {
  provider: SignInProvider
  isSuggested: boolean
  /** Whether this tile is the page's one primary button - never while the local mask is shown. */
  emphasised: boolean
  showsLastUsed: boolean
  isSigningIn: boolean
  disabled: boolean
  onChoose: () => void
}

/**
 * One sign-in tile, one line high: monogram, provider name and host. The accessible name is the
 * visible text with the action in front ("Anmelden bei Verzeichnisdienst sso.example.org"), so it
 * contains every visible word (WCAG 2.5.3).
 */
function ProviderChoice({
  provider,
  isSuggested,
  emphasised,
  showsLastUsed,
  isSigningIn,
  disabled,
  onChoose,
}: ProviderChoiceProps) {
  const signingIn = isSigningIn && isSuggested
  return (
    <Button
      variant={emphasised ? 'contained' : 'outlined'}
      fullWidth
      onClick={onChoose}
      disabled={disabled}
      sx={{
        justifyContent: 'flex-start',
        textAlign: 'left',
        gap: 1.25,
        px: 1.25,
        py: 0.75,
        minHeight: 44,
        borderRadius: `${radius.md}px`,
        '&:hover .login-choice-arrow': { transform: 'translateX(3px)' },
      }}
    >
      <ProviderMonogram
        name={provider.displayName}
        tone={emphasised ? 'inverse' : 'accent'}
        size={26}
      />
      <Box
        component="span"
        sx={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'baseline', gap: 1 }}
      >
        <Box
          component="span"
          sx={{ fontSize: fontSize.text, fontWeight: 600, lineHeight: 1.3, whiteSpace: 'nowrap' }}
        >
          {signingIn ? (
            'Anmeldung läuft …'
          ) : (
            <>
              <Box component="span" sx={visuallyHidden}>
                Anmelden bei
              </Box>{' '}
              {provider.displayName}
            </>
          )}
        </Box>{' '}
        <Box
          component="span"
          sx={{
            flex: 1,
            minWidth: 0,
            fontSize: fontSize.meta,
            fontWeight: 400,
            lineHeight: 1.3,
            fontFamily: fontFamily.mono,
            color: emphasised ? 'inherit' : 'text.secondary',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {providerHost(provider.issuerUri)}
          {showsLastUsed && (
            <>
              {' · '}
              <Box component="span" sx={{ fontFamily: fontFamily.sans }}>
                Zuletzt verwendet
              </Box>
            </>
          )}
        </Box>
      </Box>
      <ArrowForwardRoundedIcon
        className="login-choice-arrow"
        fontSize="small"
        sx={{
          flex: 'none',
          opacity: emphasised ? 1 : 0.6,
          transition: 'transform 150ms ease-out',
        }}
      />
    </Button>
  )
}

export default function LoginPage() {
  const location = useLocation()
  usePageTitle('Anmelden')
  const mode = useAuthStore((s) => s.mode)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const error = useAuthStore((s) => s.error)
  const isLoading = useAuthStore((s) => s.isLoading)
  const isSigningIn = useAuthStore((s) => s.isSigningIn)
  const loginOidc = useAuthStore((s) => s.loginOidc)
  const providers = useAuthStore((s) => s.providers)
  const localAccounts = useAuthStore((s) => s.localAccounts)
  const suggestedProvider = useAuthStore((s) => s.suggestedProvider)
  const attemptSilentSignIn = useAuthStore((s) => s.attemptSilentSignIn)
  const isSilentSignInPending = useAuthStore((s) => s.isSilentSignInPending)
  // ADR-0025: last used provider, else the default, else the first gets the one primary button
  // (guidelines 5.1).
  const suggested = suggestedProvider()
  const lastUsedId = lastUsedProviderId()
  // The provider sign-in leaves this page, so the route travels with the flow itself.
  const returnTo = redirectTargetOf(location.state, location.search)

  // Starts the automatic sign-in of a running provider session, only once the configuration is
  // loaded, carrying the requested route. attemptSilentSignIn decides whether it applies.
  useEffect(() => {
    if (isLoading) return
    void attemptSilentSignIn(returnTo)
  }, [isLoading, attemptSilentSignIn, returnTo])

  if (isAuthenticated) {
    return <Navigate to={returnTo} replace />
  }

  const hasChoice = mode === 'oidc' && providers.length > 0
  // ADR-0033, Entscheidung 4: the mask appears only while the management is switched on. Local
  // system administrators keep their own page, which is reachable at all times.
  const hasLocalForm = mode === 'oidc' && localAccounts.enabled
  // Tiles are disabled while an automatic redirect is still pending.
  const isBusy = isLoading || isSigningIn || isSilentSignInPending()

  return (
    <AuthLayout>
      {/* The branding read endpoint is public so this pre-session page can carry the brand. */}
      {/* The heading names the page, not the product. */}
      <PageHeading title="Anmelden" variant="h5" sx={{ mb: 3 }} />

      {error && (
        <Alert severity="error" sx={{ mb: 2.5, textAlign: 'left' }}>
          <AlertTitle>Anmeldung fehlgeschlagen</AlertTitle>
          {error}
        </Alert>
      )}

      {/* The providers come first - most people of an installation sign in there. */}
      {hasChoice && (
        <Box component="section" role="group" aria-labelledby="login-choice-title">
          <SectionHead id="login-choice-title" underline={false}>
            Identitätsanbieter
          </SectionHead>
          <Typography sx={{ fontSize: fontSize.text, color: 'text.secondary', mt: 0.5, mb: 1.5 }}>
            {providers.length > 1
              ? 'Wählen Sie den Identitätsanbieter, bei dem Sie ein Konto haben.'
              : 'Melden Sie sich mit dem Konto Ihrer Organisation an.'}
          </Typography>
          <Stack spacing={0.75}>
            {providers.map((provider) => (
              <ProviderChoice
                key={provider.id}
                provider={provider}
                isSuggested={provider.id === suggested?.id}
                emphasised={provider.id === suggested?.id}
                showsLastUsed={providers.length > 1 && provider.id === lastUsedId}
                isSigningIn={isSigningIn}
                disabled={isBusy}
                onChoose={() => void loginOidc(provider.id, { returnTo })}
              />
            ))}
          </Stack>
        </Box>
      )}

      {hasChoice && hasLocalForm && <Divider sx={{ my: 3 }} />}

      {/* Local accounts follow the providers; their „Anmelden" stays secondary. */}
      {hasLocalForm && (
        <LocalSignInForm
          title="Konto dieser Installation"
          description="Melden Sie sich mit Ihrer E-Mail-Adresse und Ihrem Passwort an."
          showPasswordReset={localAccounts.passwordResetEnabled}
          showSelfRegistration={localAccounts.selfRegistrationEnabled}
          disabled={isLoading}
          emphasised={!hasChoice}
        />
      )}

      <Divider sx={{ my: 3 }} />
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start', color: 'text.secondary' }}>
        <LockOutlinedIcon
          aria-hidden="true"
          sx={{ fontSize: iconSize.sm, mt: '1px', flex: 'none' }}
        />
        <Typography sx={{ fontSize: fontSize.meta, lineHeight: 1.5 }}>
          {trustNote(hasChoice, hasLocalForm)}
        </Typography>
      </Stack>

      {/* ADR-0033, Entscheidung 4: while the management is switched off, this link is the
          only visible way to the local system administrators' sign-in. */}
      {!hasLocalForm && (
        <TextLink to={SYSTEM_LOGIN_ROUTE} sx={{ mt: 2 }}>
          Anmeldung für die Systemverwaltung
        </TextLink>
      )}
    </AuthLayout>
  )
}

/** The trust note, worded for what this installation actually offers. */
function trustNote(hasChoice: boolean, hasLocalForm: boolean): string {
  if (hasChoice && hasLocalForm) {
    return 'Bei Anmeldung über einen Identitätsanbieter erhält opaa kein Kennwort. Das Passwort eines Kontos dieser Installation speichert opaa nur als nicht umkehrbaren Prüfwert.'
  }
  if (hasChoice) {
    return 'Die Anmeldung erfolgt beim Identitätsanbieter. opaa erhält kein Kennwort und speichert keines.'
  }
  if (hasLocalForm) {
    return 'Das Passwort eines Kontos dieser Installation speichert opaa nur als nicht umkehrbaren Prüfwert.'
  }
  return 'Für diese Installation ist derzeit keine Anmeldung eingerichtet. Die Systemverwaltung meldet sich über die Anmeldung für die Systemverwaltung an.'
}
