import { useEffect, useRef } from 'react'
import Alert from '@mui/material/Alert'
import Stack from '@mui/material/Stack'
import FormField from '@/shared/ui/form/FormField'
import { secretFieldLabel } from './connectedAccountLabels'
import type { ConnectAccountForm } from './useConnectAccountForm'

/** The fields of `useConnectAccountForm`: the refusal first, then user name and secret. */
export default function ConnectAccountFields({ form }: { form: ConnectAccountForm }) {
  const errorRef = useRef<HTMLDivElement>(null)
  const { error } = form

  useEffect(() => {
    if (error) errorRef.current?.focus()
  }, [error])

  return (
    <Stack spacing={2}>
      {error && (
        <Alert severity="error" role="alert" tabIndex={-1} ref={errorRef}>
          {error}
        </Alert>
      )}
      {form.withUsername && (
        <FormField
          label="Benutzername"
          value={form.username}
          onChange={(event) => form.setUsername(event.target.value)}
          autoComplete="off"
          required
          error={form.attempted && form.usernameMissing}
          helperText={
            form.attempted && form.usernameMissing ? 'Bitte den Benutzernamen angeben.' : undefined
          }
          slotProps={{ htmlInput: { maxLength: 255 } }}
        />
      )}
      <FormField
        label={secretFieldLabel(form.target.secretForm)}
        type="password"
        value={form.secret}
        onChange={(event) => form.setSecret(event.target.value)}
        autoComplete="new-password"
        required
        error={form.attempted && form.secretMissing}
        helperText={
          form.attempted && form.secretMissing
            ? 'Bitte ausfüllen. Wird nach dem Absenden aus dem Feld gelöscht und nie wieder angezeigt.'
            : 'Wird nach dem Absenden aus dem Feld gelöscht und nie wieder angezeigt.'
        }
        slotProps={{ htmlInput: { maxLength: 4096 } }}
      />
    </Stack>
  )
}
