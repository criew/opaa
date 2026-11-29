import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import FormField from '@/shared/ui/form/FormField'
import { secretHint, type Draft, type SECRET_ENDPOINTS } from './connectionProfileDraft'

interface ProfileRegistrationFieldsProps {
  draft: Draft
  onDraft: (draft: Draft) => void
  secret: string
  onSecret: (secret: string) => void
  /** A stored secret must not follow a moved endpoint: a new one is required, or none at all. */
  secretMustFollow: boolean
  movedSecretEndpoints: ReadonlyArray<(typeof SECRET_ENDPOINTS)[number]>
  withoutSecret: boolean
  onWithoutSecret: (withoutSecret: boolean) => void
  sendsNoSecret: boolean
  clientSecretSet: boolean | undefined
}

/** The app registration of a profile: client id and secret, the secret's expiry and the tenant. */
export default function ProfileRegistrationFields({
  draft,
  onDraft,
  secret,
  onSecret,
  secretMustFollow,
  movedSecretEndpoints,
  withoutSecret,
  onWithoutSecret,
  sendsNoSecret,
  clientSecretSet,
}: ProfileRegistrationFieldsProps) {
  return (
    <>
      <FormField
        label="Client-ID"
        required
        size="small"
        value={draft.clientId}
        onChange={(e) => onDraft({ ...draft, clientId: e.target.value })}
      />
      <FormField
        label="Client-Secret"
        type="password"
        size="small"
        autoComplete="new-password"
        required={secretMustFollow && !withoutSecret}
        disabled={sendsNoSecret}
        value={sendsNoSecret ? '' : secret}
        onChange={(e) => onSecret(e.target.value)}
        helperText={
          secretMustFollow
            ? secretHint(movedSecretEndpoints)
            : clientSecretSet
              ? 'Ein Secret ist hinterlegt. Leer lassen, um es zu behalten.'
              : 'Wird verschlüsselt gespeichert und nie wieder angezeigt.'
        }
      />
      {secretMustFollow && (
        <FormControlLabel
          control={
            <Checkbox checked={withoutSecret} onChange={(e) => onWithoutSecret(e.target.checked)} />
          }
          label="Ohne Client-Secret speichern (öffentlicher Client)"
        />
      )}
      <FormField
        label="Ablaufdatum des Secrets"
        type="date"
        size="small"
        value={draft.clientSecretExpiresOn}
        onChange={(e) => onDraft({ ...draft, clientSecretExpiresOn: e.target.value })}
        helperText="opaa warnt 14 Tage vorher."
      />
      <FormField
        label="Mandant"
        size="small"
        value={draft.tenant}
        onChange={(e) => onDraft({ ...draft, tenant: e.target.value })}
      />
    </>
  )
}
