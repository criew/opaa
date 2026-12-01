import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import type { ConnectedAccount } from '@/shared/api/types'
import { secretFormLabel } from './connectedAccountLabels'
import ConnectAccountFields from './ConnectAccountFields'
import { useConnectAccountForm, type ConnectTarget } from './useConnectAccountForm'
import { fontSize } from '@/shared/theme/tokens'
import FormDialog from '@/shared/ui/dialog/FormDialog'

export type { ConnectTarget } from './useConnectAccountForm'

interface ConnectAccountDialogProps {
  target: ConnectTarget
  onClose: () => void
  onConnected: (account: ConnectedAccount) => void
}

/** What the person is told about who sees what of a connected account, wherever she connects it. */
export const CONNECT_PRIVACY_NOTE =
  'Wer was sieht: Kontonamen und Inhalte Ihrer privaten Bibliotheken sehen nur Sie. Die Systemverwaltung sieht nur gerundete Anzahlen; Verbinden und Trennen stehen unter einem Pseudonym im Verbindungsprotokoll der Revision.'

/**
 * Enters the caller's own secret for one profile. The form follows `secretForm` alone - no
 * connector-specific fields. The secret lives only while this dialog is mounted and is cleared
 * after every attempt; the caller mounts the dialog per attempt.
 */
export default function ConnectAccountDialog({
  target,
  onClose,
  onConnected,
}: ConnectAccountDialogProps) {
  const form = useConnectAccountForm(target, onConnected)
  const titleId = `connect-account-title-${target.profileId}`

  return (
    <FormDialog
      titleId={titleId}
      title={`${target.reconnect ? 'Konto neu verbinden' : 'Konto verbinden'}: ${target.name}`}
      submitLabel="Verbinden"
      onSubmit={() => void form.submit()}
      onClose={onClose}
      busy={form.busy}
      busyAnnouncement="Anmeldung wird geprüft"
    >
      <Stack spacing={2}>
        <Typography sx={{ fontSize: fontSize.text, color: 'text.secondary' }}>
          Geben Sie Ihre eigenen Zugangsdaten für diesen Zugang ein (
          {secretFormLabel(target.secretForm)}). opaa prüft die Anmeldung beim Anbieter, bevor es
          sie verschlüsselt speichert.
        </Typography>
        <Typography sx={{ fontSize: fontSize.text, color: 'text.secondary' }}>
          {CONNECT_PRIVACY_NOTE}
        </Typography>
        <ConnectAccountFields form={form} />
      </Stack>
    </FormDialog>
  )
}
