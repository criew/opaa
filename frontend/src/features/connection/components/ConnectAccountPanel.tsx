import { useId, type KeyboardEvent } from 'react'
import Box from '@mui/material/Box'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import type { ConnectableProfile, ConnectedAccount, PersonalSecretForm } from '@/shared/api/types'
import BusyButton from '@/shared/ui/a11y/BusyButton'
import { fontSize } from '@/shared/theme/tokens'
import { CONNECT_PRIVACY_NOTE } from './ConnectAccountDialog'
import ConnectAccountFields from './ConnectAccountFields'
import { useConnectAccountForm } from './useConnectAccountForm'
import { secretFormLabel } from './connectedAccountLabels'

interface ConnectAccountPanelProps {
  profile: ConnectableProfile
  onConnected: (account: ConnectedAccount) => void
  /** Leaves for the provider's consent; the caller keeps what must survive the trip. */
  onAuthorize: () => void
  authorizing: boolean
}

function SecretForm({
  profile,
  secretForm,
  onConnected,
}: {
  profile: ConnectableProfile
  secretForm: PersonalSecretForm
  onConnected: (account: ConnectedAccount) => void
}) {
  const form = useConnectAccountForm(
    { profileId: profile.profileId, name: profile.name, secretForm, reconnect: false },
    onConnected,
  )
  // Enter in a field sends this form, not the wizard around it.
  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
      event.preventDefault()
      void form.submit()
    }
  }
  return (
    <Box onKeyDown={handleKeyDown}>
      <Typography sx={{ fontSize: fontSize.text, color: 'text.secondary', mb: 2 }}>
        Geben Sie Ihre eigenen Zugangsdaten ein ({secretFormLabel(secretForm)}). opaa prüft die
        Anmeldung beim Anbieter, bevor es sie verschlüsselt speichert.
      </Typography>
      <ConnectAccountFields form={form} />
      <BusyButton
        variant="outlined"
        sx={{ mt: 2 }}
        busy={form.busy}
        busyAnnouncement="Anmeldung wird geprüft"
        onClick={() => void form.submit()}
      >
        Prüfen und verbinden
      </BusyButton>
    </Box>
  )
}

/**
 * Connects the caller's own account on a profile in place, where a private library needs it:
 * the secret form, or the way to the provider's consent. The privacy note goes with it as in
 * „Verbundene Konten“.
 */
export default function ConnectAccountPanel({
  profile,
  onConnected,
  onAuthorize,
  authorizing,
}: ConnectAccountPanelProps) {
  const headingId = useId()
  return (
    <Box
      component="section"
      aria-labelledby={headingId}
      data-testid="connect-account-panel"
      sx={{ pl: 2, borderLeft: 2, borderColor: 'divider' }}
    >
      <Typography
        id={headingId}
        component="h3"
        sx={{ fontSize: fontSize.text, fontWeight: 600, mb: 1 }}
      >
        Konto verbinden: {profile.name}
      </Typography>
      <Stack spacing={2}>
        {profile.secretForm ? (
          <SecretForm profile={profile} secretForm={profile.secretForm} onConnected={onConnected} />
        ) : profile.authMethod === 'OAUTH' ? (
          <Box>
            <Typography sx={{ fontSize: fontSize.text, color: 'text.secondary', mb: 2 }}>
              Sie melden sich beim Anbieter an und stimmen dort zu, dass opaa Inhalte Ihres Kontos
              für Ihre privaten Bibliotheken lesen darf. Danach kommen Sie hierher zurück; Ihre
              Eingaben bleiben erhalten.
            </Typography>
            <BusyButton
              variant="outlined"
              busy={authorizing}
              busyAnnouncement="Weiterleitung zum Anbieter"
              onClick={onAuthorize}
            >
              Beim Anbieter verbinden
            </BusyButton>
          </Box>
        ) : (
          <Typography sx={{ fontSize: fontSize.text, color: 'text.secondary' }}>
            Diese Anmeldeart lässt sich in dieser Version noch nicht verbinden.
          </Typography>
        )}
        <Typography sx={{ fontSize: fontSize.meta, color: 'text.secondary' }}>
          {CONNECT_PRIVACY_NOTE}
        </Typography>
      </Stack>
    </Box>
  )
}
