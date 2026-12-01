import Alert from '@mui/material/Alert'
import Link from '@mui/material/Link'
import { Link as RouterLink } from 'react-router'
import { CONNECTED_ACCOUNTS_ROUTE } from '@/shared/routes'
import Box from '@mui/material/Box'
import FormHelperText from '@mui/material/FormHelperText'
import FormControlLabel from '@mui/material/FormControlLabel'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import FormFieldLabel from '@/shared/ui/form/FormFieldLabel'
import { hostOf } from './sourceCore/common'
import type { ConnectableProfile, SourceTypeDescriptor } from '@/shared/api/types'
import {
  PROFILES_FORBIDDEN_NOTICE,
  useConnectedAccountsOffered,
  type ConnectionProfileOptionsState,
} from '@/features/connection'
import {
  OWN_ADDRESS,
  admitsLibraries,
  onOwnAccount,
  onlyPersons,
  privateConnection,
  profileChoices,
} from './connectionChoice'
import { ownAddressAllowed } from './sourceCore/sourceConnection'
import { fontSize } from '@/shared/theme/tokens'
import EmptyState from '@/shared/ui/states/EmptyState'
import LoadError from '@/shared/ui/states/LoadError'
import LoadingState from '@/shared/ui/states/LoadingState'

interface ConnectionProfileSelectProps {
  descriptor: SourceTypeDescriptor
  state: ConnectionProfileOptionsState
  /** The choice in effect ({@link effectiveConnection}). */
  value: string | null
  onChange: (value: string) => void
  /** Whether „Eigene Adresse“ belongs to the choice at all; it is offered only where admitted. */
  offerOwnAddress: boolean
  /** A profile not to offer, such as the one a library is already connected through. */
  excludeProfileId?: string
  /**
   * For a private library: only the caller's own connected accounts, each once; an empty choice
   * leads to „Verbundene Konten“. Otherwise a profile with an own account is offered again as a
   * private library in its own group, a persons-only profile only there.
   */
  onlyOwnAccounts?: boolean
  /** Whether the private library is a choice here at all - in the creation wizard. */
  offerPrivate?: boolean
  /**
   * With `offerPrivate`: profiles the caller may still connect an own account on, offered as a
   * private way whose account is connected in place before the source.
   */
  unconnected?: ConnectableProfile[]
  /** Lists a single way as well, where nothing else names it (the dialog „Zugang wechseln“). */
  showSingle?: boolean
  /** Shown at the choice, e.g. when the form was sent without one. */
  error?: string
  idPrefix: string
}

/**
 * The choice of a connection profile ("Zugang") among those the person may use now, as listed by
 * the server; „Eigene Adresse“ only where the type admits it. Without any usable way the field
 * says who sets up profiles.
 */
export default function ConnectionProfileSelect({
  descriptor,
  state,
  value,
  onChange,
  offerOwnAddress,
  excludeProfileId,
  onlyOwnAccounts = false,
  offerPrivate = false,
  unconnected = [],
  showSingle = false,
  error,
  idPrefix,
}: ConnectionProfileSelectProps) {
  // „Verbundene Konten“ exists only while the person has something to connect there.
  const accountsOffered = useConnectedAccountsOffered()
  const options = state.options.filter((option) => option.id !== excludeProfileId)
  const ownOffered = offerOwnAddress && ownAddressAllowed(descriptor)
  const headingId = `${idPrefix}-connection-heading`
  const errorId = `${idPrefix}-connection-choice-error`
  const sharedOptions = onlyOwnAccounts ? options : options.filter(admitsLibraries)
  const privateOptions = offerPrivate && !onlyOwnAccounts ? options.filter(onOwnAccount) : []
  const toConnect = offerPrivate && !onlyOwnAccounts ? unconnected : []
  const selectable = [
    ...(ownOffered ? [OWN_ADDRESS] : []),
    ...profileChoices(sharedOptions),
    ...profileChoices(privateOptions).map(privateConnection),
    ...toConnect.map((profile) => privateConnection(profile.profileId)),
  ]

  const rows: { value: string; label: string; detail: string }[] = [
    ...sharedOptions.map((option) => ({
      value: option.id,
      label: option.name,
      detail: hostOf(option.serverUrl),
    })),
    ...privateOptions.map((option) => ({
      value: privateConnection(option.id),
      label: `${option.name} · privat`,
      detail: 'nur für Sie, später nicht änderbar',
    })),
    ...toConnect.map((profile) => ({
      value: privateConnection(profile.profileId),
      label: `${profile.name} · privat`,
      detail: 'Ihr Konto ist noch nicht verbunden',
    })),
    ...(ownOffered ? [{ value: OWN_ADDRESS, label: 'Eigene Adresse', detail: '' }] : []),
  ]

  // Guidelines 5.11: a persons-only type with one private way has no choice; it stands as a line,
  // already chosen (effectiveConnection), with its consequence.
  const soleLine =
    rows.length === 1 &&
    privateOptions.length === 1 &&
    toConnect.length === 0 &&
    onlyPersons(descriptor)
  // One way needs no list where the row „Verbindung“ names it; the private way is never chosen by
  // itself, so it is always listed.
  const showList =
    !soleLine &&
    (rows.length > 1 ||
      privateOptions.length > 0 ||
      toConnect.length > 0 ||
      (showSingle && rows.length === 1))

  const rowText = (row: (typeof rows)[number]) => (
    <Box component="span" sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 1.5 }}>
      <Box component="span" sx={{ fontSize: fontSize.text }}>
        {row.label}
      </Box>
      {row.detail && (
        <Box component="span" sx={{ fontSize: fontSize.text, color: 'text.secondary' }}>
          {row.detail}
        </Box>
      )}
    </Box>
  )

  return (
    <Box data-testid={`${idPrefix}-connection`}>
      {state.loaded && !state.error && (showList || soleLine) && (
        <FormFieldLabel id={headingId}>Zugang</FormFieldLabel>
      )}
      {state.loaded && !state.error && soleLine && (
        <Box data-testid={`${idPrefix}-connection-sole`}>{rowText(rows[0])}</Box>
      )}
      {!state.loaded && (
        <Box sx={{ mb: 1.5 }}>
          <LoadingState shape="lines" count={2} />
        </Box>
      )}
      {state.error && (
        <Box data-testid={`${idPrefix}-connection-error`}>
          {state.forbidden ? (
            <EmptyState kind="noAccess" message={PROFILES_FORBIDDEN_NOTICE} />
          ) : (
            <LoadError
              message="Die Zugänge konnten nicht geladen werden."
              detail={state.error}
              onRetry={() => state.retry?.()}
            />
          )}
        </Box>
      )}
      {showList && (
        <RadioGroup
          aria-labelledby={headingId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        >
          {rows.map((row) => (
            <FormControlLabel
              key={row.value}
              value={row.value}
              control={<Radio size="small" />}
              sx={{ mr: 0, alignItems: 'center' }}
              label={rowText(row)}
            />
          ))}
        </RadioGroup>
      )}
      {error && (
        <FormHelperText error id={errorId}>
          {error}
        </FormHelperText>
      )}
      {state.error ? null : onlyOwnAccounts ? (
        state.loaded &&
        selectable.length === 0 && (
          <Alert severity="info" sx={{ mt: 1.5 }} data-testid={`${idPrefix}-connection-none`}>
            Auf keinem weiteren Zugang für „{descriptor.displayName}“ haben Sie ein verbundenes
            Konto.{' '}
            {accountsOffered === false ? (
              'Zugänge für verbundene Konten gibt die Systemverwaltung frei.'
            ) : (
              <>
                Konten verbinden Sie unter{' '}
                <Link component={RouterLink} to={CONNECTED_ACCOUNTS_ROUTE}>
                  Verbundene Konten
                </Link>
                .
              </>
            )}
          </Alert>
        )
      ) : state.loaded && selectable.length === 0 ? (
        <Alert severity="info" sx={{ mt: 1.5 }} data-testid={`${idPrefix}-connection-none`}>
          Für die Quellart „{descriptor.displayName}“ steht Ihnen{' '}
          {excludeProfileId ? 'kein weiterer Zugang' : 'kein Zugang'} zur Verfügung; die
          Systemverwaltung richtet Zugänge ein.
        </Alert>
      ) : null}
    </Box>
  )
}
