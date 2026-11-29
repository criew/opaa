import { useEffect, useState } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import MenuItem from '@mui/material/MenuItem'
import Stack from '@mui/material/Stack'
import FormField from '@/shared/ui/form/FormField'
import Typography from '@mui/material/Typography'
import type {
  ConnectionAuthMethod,
  ConnectionOwnership,
  ConnectionProfileImpactResponse,
  ConnectionProfileResponse,
  ConnectionProfileUpdateRequest,
  SourceTypeDescriptor,
} from '@/shared/api/types'
import {
  changeRejected,
  createConnectionProfile,
  getConnectionRedirectUri,
  needsConfirmation,
  previewConnectionProfileChange,
  updateConnectionProfile,
} from '../api/connectionProfileApi'
import { confirmAction } from '@/shared/stores/confirmStore'
import { AUTH_METHOD_LABELS, OWNERSHIP_LABELS, admitsProfiles } from './connectionProfileLabels'
import {
  addressHint,
  blankToNull,
  connectorDefaults,
  draftFrom,
  ENDPOINT_FIELDS,
  endpointError,
  ownershipsFor,
  SECRET_ENDPOINTS,
  WITH_REGISTRATION,
  WITH_SCOPES,
  type Draft,
} from './connectionProfileDraft'
import ProfileChangePreview from './ProfileChangePreview'
import ProfileDefaultsFields from './ProfileDefaultsFields'
import ProfileRedirectNotice from './ProfileRedirectNotice'
import ProfileRegistrationFields from './ProfileRegistrationFields'
import ServiceAccountKeyField from './ServiceAccountKeyField'
import SourceTypeSelect from './SourceTypeSelect'
import { reachesLibraries as changeReachesLibraries } from './profileChange'
import FormDialog from '@/shared/ui/dialog/FormDialog'
import LoadingState from '@/shared/ui/states/LoadingState'
import { errorMessage } from '@/shared/utils/errorMessage'

interface ConnectionProfileFormDialogProps {
  open: boolean
  /** The profile being edited; `null` creates a new one. */
  profile: ConnectionProfileResponse | null
  sourceTypes: SourceTypeDescriptor[]
  /** Whether the answer for `sourceTypes` is in, successful or not. */
  sourceTypesLoaded: boolean
  onClose: () => void
  onSaved: (profile: ConnectionProfileResponse) => void
}

/**
 * Creates and edits a connection profile; fields follow the source type's description, which an
 * edit waits for since it sends every field back. An edit reaching the profile's libraries shows
 * a preview first; a change that discards anything asks once more with the server's question.
 */
export default function ConnectionProfileFormDialog({
  open,
  profile,
  sourceTypes,
  sourceTypesLoaded,
  onClose,
  onSaved,
}: ConnectionProfileFormDialogProps) {
  const [sourceType, setSourceType] = useState<string | null>(profile?.sourceType ?? null)
  const [draft, setDraft] = useState<Draft>(() => draftFrom(profile))
  const [secret, setSecret] = useState('')
  // a public client: saving clears the stored secret instead of entering a new one
  const [withoutSecret, setWithoutSecret] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [preview, setPreview] = useState<{
    token: string
    impact: ConnectionProfileImpactResponse
  } | null>(null)

  // undefined while asked, null where the server has no public address
  const [redirect, setRedirect] = useState<{ uri: string | null } | 'failed' | undefined>()

  const isEdit = profile !== null
  const connectorTypes = sourceTypes.filter((type) => !type.uploads)
  const selectableTypes = connectorTypes.filter(admitsProfiles)
  // With a single possible type there is nothing to choose; it is preselected.
  const chosenType =
    sourceType ?? (!isEdit && selectableTypes.length === 1 ? selectableTypes[0].type : null)
  const descriptor = sourceTypes.find((type) => type.type === chosenType) ?? null
  // While editing, the profile's own method stays offered even if the list has not loaded yet.
  const methods: ConnectionAuthMethod[] =
    descriptor?.signIns.map((signIn) => signIn.method) ?? (profile ? [profile.authMethod] : [])
  const method = draft.authMethod === '' ? null : draft.authMethod
  const signIn = descriptor?.signIns.find((offered) => offered.method === method)
  const ownerships = ownershipsFor(signIn)
  // the endpoints the connector leaves to the profile, each required then
  const endpointFields = ENDPOINT_FIELDS.filter((field) => signIn?.profileEndpoints?.[field.flag])
  const defaultKeys = descriptor?.profileDefaults ?? []
  const fixedAddress = descriptor?.serverAddress.fixed ?? null
  const schemes = descriptor?.serverAddress.schemes ?? ['https', 'http']
  const usesRegistration = method !== null && WITH_REGISTRATION.includes(method)
  const usesScopes = method !== null && WITH_SCOPES.includes(method)
  // a service account key names its client id itself
  const usesKey = method === 'SERVICE_ACCOUNT_KEY'
  const showFields = isEdit || (descriptor !== null && descriptor.profileSupport !== 'FORBIDDEN')
  const descriptorMissing = isEdit && descriptor === null
  // the server refuses to keep a stored secret while a token or revocation endpoint moves
  const enteredEndpoint = (key: (typeof SECRET_ENDPOINTS)[number]) =>
    endpointFields.some((field) => field.key === key) ? draft[key].trim() : ''
  const movedSecretEndpoints = SECRET_ENDPOINTS.filter((key) => {
    const entered = enteredEndpoint(key)
    return entered !== '' && entered !== (profile?.[key] ?? '')
  })
  const secretMustFollow =
    profile !== null &&
    profile.clientSecretSet &&
    profile.authMethod !== 'SERVICE_ACCOUNT_KEY' &&
    usesRegistration &&
    !usesKey &&
    movedSecretEndpoints.length > 0
  const sendsNoSecret = secretMustFollow && withoutSecret
  const complete =
    showFields &&
    !descriptorMissing &&
    draft.name.trim() !== '' &&
    (fixedAddress !== null || draft.serverUrl.trim() !== '') &&
    method !== null &&
    ownerships.includes(draft.ownership) &&
    (!usesRegistration || usesKey || draft.clientId.trim() !== '') &&
    endpointFields.every(
      (field) => draft[field.key].trim() !== '' && endpointError(field, draft[field.key]) === null,
    ) &&
    (!secretMustFollow || withoutSecret || secret.trim() !== '')

  const asksRedirect = method === 'OAUTH' && redirect === undefined
  useEffect(() => {
    if (!asksRedirect) return
    let active = true
    getConnectionRedirectUri()
      .then((uri) => {
        if (active) setRedirect({ uri })
      })
      .catch(() => {
        if (active) setRedirect('failed')
      })
    return () => {
      active = false
    }
  }, [asksRedirect])

  function close() {
    if (!submitting) onClose()
  }

  function fields() {
    return {
      name: draft.name.trim(),
      serverUrl: fixedAddress ?? draft.serverUrl.trim(),
      authMethod: method as ConnectionAuthMethod,
      ownership: draft.ownership,
      // the server takes a key's client id from the key; the stored one keeps the preview honest
      clientId: usesKey
        ? (profile?.clientId ?? null)
        : usesRegistration
          ? blankToNull(draft.clientId)
          : null,
      tenant: usesRegistration && !usesKey ? blankToNull(draft.tenant) : null,
      clientSecretExpiresOn: usesRegistration ? blankToNull(draft.clientSecretExpiresOn) : null,
      scopes: usesScopes ? blankToNull(draft.scopes) : null,
      ...Object.fromEntries(
        ENDPOINT_FIELDS.map((field) => [
          field.key,
          endpointFields.includes(field) ? blankToNull(draft[field.key]) : null,
        ]),
      ),
      clientSecret: sendsNoSecret
        ? ''
        : usesRegistration && secret.trim() !== ''
          ? secret.trim()
          : undefined,
      connectorSettings: connectorDefaults(defaultKeys, draft.defaults),
    }
  }

  async function save(confirmDiscard: boolean): Promise<ConnectionProfileResponse> {
    if (profile) {
      return updateConnectionProfile(profile.id, { ...fields(), confirmDiscard })
    }
    return createConnectionProfile({
      ...fields(),
      sourceType: chosenType as string,
    })
  }

  const update: ConnectionProfileUpdateRequest | null = complete && profile ? fields() : null
  const reachesLibraries =
    profile !== null &&
    update !== null &&
    profile.connectionCount > 0 &&
    changeReachesLibraries(profile, update)
  const token = JSON.stringify(update)
  const shownPreview = preview?.token === token ? preview.impact : null
  const refused = shownPreview !== null && shownPreview.rejectedLibraries > 0

  async function loadPreview(): Promise<ConnectionProfileImpactResponse | null> {
    if (!profile || !update) return null
    const impact = await previewConnectionProfileChange(profile.id, update)
    setPreview({ token, impact })
    return impact
  }

  /** Labels of the fields that still lack a usable value, in the order of the form. */
  function missingFields(): string[] {
    if (!showFields) return ['Quellart']
    return [
      draft.name.trim() === '' && 'Name',
      fixedAddress === null && draft.serverUrl.trim() === '' && 'Server-Adresse',
      method === null && 'Anmeldeart',
      !ownerships.includes(draft.ownership) && 'Besitzart',
      usesRegistration && !usesKey && draft.clientId.trim() === '' && 'Client-ID',
      ...endpointFields.map(
        (field) =>
          (draft[field.key].trim() === '' || endpointError(field, draft[field.key]) !== null) &&
          field.label,
      ),
      secretMustFollow && !withoutSecret && secret.trim() === '' && 'Client-Secret',
    ].filter((label): label is string => typeof label === 'string')
  }

  async function handleSubmit() {
    if (!complete) {
      const missing = missingFields()
      if (missing.length > 0) setError(`Bitte ausfüllen: ${missing.join(', ')}.`)
      return
    }
    if (refused) {
      setError(
        'Nichts wurde gespeichert: Der Konnektor lehnt die Änderung ab. Die Gründe je Bibliothek stehen in der Vorschau.',
      )
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      if (reachesLibraries && shownPreview === null) {
        await loadPreview()
        return
      }
      let saved: ConnectionProfileResponse
      try {
        saved = await save(false)
      } catch (err) {
        if (!profile || !needsConfirmation(err)) throw err
        // the server's question names what is discarded - the same text the preview quotes
        const confirmed = await confirmAction({
          question: `Änderung an „${profile.name}“ speichern?`,
          consequence:
            err instanceof Error
              ? err.message
              : 'Die Änderung verwirft Zugangsdaten oder Abgleichstände.',
          confirmLabel: 'Speichern',
          tone: 'danger',
        })
        if (!confirmed) return
        saved = await save(true)
      }
      onSaved(saved)
      onClose()
    } catch (err) {
      if (changeRejected(err)) {
        setError(
          `Nichts wurde gespeichert: ${errorMessage(err, 'Der Konnektor lehnt die Änderung ab.')} Die Gründe je Bibliothek stehen in der Vorschau.`,
        )
        await loadPreview().catch(() => null)
      } else {
        setError(errorMessage(err, 'Der Zugang konnte nicht gespeichert werden.'))
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <FormDialog
      open={open}
      title={isEdit ? `„${profile.name}“ bearbeiten` : 'Neuer Zugang'}
      submitLabel={
        !isEdit ? 'Anlegen' : reachesLibraries && shownPreview === null ? 'Weiter' : 'Speichern'
      }
      onSubmit={() => void handleSubmit()}
      onClose={close}
      busy={submitting}
      busyAnnouncement={
        reachesLibraries && shownPreview === null
          ? 'Auswirkungen werden ermittelt'
          : 'Zugang wird gespeichert'
      }
      hideSubmit={descriptorMissing}
    >
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      {descriptorMissing && !sourceTypesLoaded && (
        <Box sx={{ mb: 2 }}>
          <LoadingState shape="lines" count={2} />
        </Box>
      )}
      {descriptorMissing && sourceTypesLoaded && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Die Angaben der Quellart liegen nicht vor. Ohne sie gingen die Vorgaben des Zugangs beim
          Speichern verloren. Bitte die Seite neu laden und erneut bearbeiten.
        </Alert>
      )}
      <Stack spacing={2} sx={{ mt: 1 }}>
        {!isEdit && (
          <SourceTypeSelect
            types={connectorTypes}
            value={chosenType}
            onChange={(next) => {
              setSourceType(next)
              setDraft({ ...draft, authMethod: '', defaults: {} })
            }}
          />
        )}
        {showFields && (
          <>
            <FormField
              label="Name"
              required
              size="small"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              helperText="Erscheint in der Auswahl, z. B. „Zugang Nextcloud intern“."
            />
            {fixedAddress === null ? (
              <FormField
                label="Server-Adresse"
                required
                size="small"
                value={draft.serverUrl}
                onChange={(e) => setDraft({ ...draft, serverUrl: e.target.value })}
                helperText={addressHint(schemes)}
              />
            ) : (
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                Die Quellart hat eine feste Adresse: {fixedAddress}
              </Typography>
            )}
            <FormField
              select
              label="Anmeldeart"
              required
              size="small"
              value={draft.authMethod}
              onChange={(e) => {
                const next = e.target.value as ConnectionAuthMethod
                const allowed = ownershipsFor(
                  descriptor?.signIns.find((signIn) => signIn.method === next),
                )
                setDraft({
                  ...draft,
                  authMethod: next,
                  ownership: allowed.includes(draft.ownership) ? draft.ownership : allowed[0],
                })
              }}
            >
              {methods.map((m) => (
                <MenuItem key={m} value={m}>
                  {AUTH_METHOD_LABELS[m]}
                </MenuItem>
              ))}
            </FormField>
            <FormField
              select
              label="Besitzart"
              required
              size="small"
              value={draft.ownership}
              onChange={(e) =>
                setDraft({ ...draft, ownership: e.target.value as ConnectionOwnership })
              }
              helperText="Welche Verbindungen auf diesem Zugang entstehen dürfen."
            >
              {ownerships.map((o) => (
                <MenuItem key={o} value={o}>
                  {OWNERSHIP_LABELS[o]}
                </MenuItem>
              ))}
            </FormField>
            {usesKey && (
              <ServiceAccountKeyField
                idPrefix="connection-profile"
                storedAccount={profile?.clientId ?? null}
                keySet={profile?.clientSecretSet ?? false}
                onChange={setSecret}
              />
            )}
            {usesRegistration && !usesKey && (
              <ProfileRegistrationFields
                draft={draft}
                onDraft={setDraft}
                secret={secret}
                onSecret={setSecret}
                secretMustFollow={secretMustFollow}
                movedSecretEndpoints={movedSecretEndpoints}
                withoutSecret={withoutSecret}
                onWithoutSecret={setWithoutSecret}
                sendsNoSecret={sendsNoSecret}
                clientSecretSet={profile?.clientSecretSet}
              />
            )}
            {usesScopes && (
              <FormField
                label="Scopes"
                size="small"
                value={draft.scopes}
                onChange={(e) => setDraft({ ...draft, scopes: e.target.value })}
                helperText={
                  signIn?.defaultScopes
                    ? `Durch Leerzeichen getrennt. Leer lassen für die Vorgabe der Quellart: „${signIn.defaultScopes}“.`
                    : 'Durch Leerzeichen getrennt, z. B. „Files.Read offline_access“.'
                }
              />
            )}
            {endpointFields.map((field) => {
              const invalid = endpointError(field, draft[field.key])
              return (
                <FormField
                  key={field.key}
                  label={field.label}
                  required
                  size="small"
                  value={draft[field.key]}
                  onChange={(e) => setDraft({ ...draft, [field.key]: e.target.value })}
                  placeholder="https://"
                  autoComplete="off"
                  error={invalid !== null}
                  helperText={
                    invalid ??
                    `${field.hint} Beginnt mit https://; eine Änderung verlangt neue Zustimmungen.`
                  }
                  slotProps={{ htmlInput: { maxLength: 2000 } }}
                />
              )
            })}
            {method === 'OAUTH' && redirect !== undefined && (
              <ProfileRedirectNotice redirect={redirect} />
            )}
            {defaultKeys.length > 0 && (
              <ProfileDefaultsFields
                defaultKeys={defaultKeys}
                values={draft.defaults}
                onChange={(key, value) =>
                  setDraft({ ...draft, defaults: { ...draft.defaults, [key]: value } })
                }
              />
            )}
          </>
        )}
        {shownPreview && profile && (
          <ProfileChangePreview
            impact={shownPreview}
            ownership={profile.ownership}
            ownershipAfter={draft.ownership}
          />
        )}
      </Stack>
    </FormDialog>
  )
}
