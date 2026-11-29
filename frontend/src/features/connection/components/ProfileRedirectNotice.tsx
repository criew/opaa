import Alert from '@mui/material/Alert'
import Typography from '@mui/material/Typography'

interface ProfileRedirectNoticeProps {
  /** `null` uri where the server has no public address; `'failed'` where it could not be asked. */
  redirect: { uri: string | null } | 'failed'
}

/** The redirect address an OAuth profile registers with the provider, or why there is none. */
export default function ProfileRedirectNotice({ redirect }: ProfileRedirectNoticeProps) {
  if (redirect === 'failed') {
    return (
      <Alert severity="warning" data-testid="connection-profile-redirect-uri">
        Die Rücksprungadresse ließ sich nicht laden. Sie lautet
        {' {OPAA_PUBLIC_BASE_URL}/connections/callback'}.
      </Alert>
    )
  }
  return redirect.uri ? (
    <Typography
      variant="body2"
      sx={{ color: 'text.secondary', wordBreak: 'break-all' }}
      data-testid="connection-profile-redirect-uri"
    >
      Rücksprungadresse für die App-Registrierung beim Anbieter: {redirect.uri}
    </Typography>
  ) : (
    <Alert severity="warning" data-testid="connection-profile-redirect-uri">
      Die öffentliche Adresse von opaa (OPAA_PUBLIC_BASE_URL) ist nicht gesetzt. Ohne sie gibt es
      keine Rücksprungadresse, und über diesen Zugang lässt sich kein Konto beim Anbieter verbinden.
      Zuständig ist der Betrieb der Installation.
    </Alert>
  )
}
