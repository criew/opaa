import { useCallback, useEffect, useId, useRef, useState } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Link from '@mui/material/Link'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { Link as RouterLink, useLocation, useNavigate } from 'react-router'
import type {
  ConnectableProfile,
  ConnectedAccount,
  ConnectedAccountsOverview,
} from '@/shared/api/types'
import {
  disconnectMyAccount,
  listMyConnectedAccounts,
  startAccountAuthorization,
} from '../api/connectedAccountApi'
import { apiErrorStatus } from '@/shared/api/apiErrorDetails'
import { leaveFor } from '@/shared/api/leaveApp'
import { forgetConsentIntent } from './consentIntentStorage'
import { useSourceTypes } from './useSourceTypes'
import BusyButton from '@/shared/ui/a11y/BusyButton'
import { confirmAction } from '@/shared/stores/confirmStore'
import { notify } from '@/shared/stores/notificationStore'
import MetaBadge from '@/shared/ui/MetaBadge'
import PageSection from '@/shared/ui/PageSection'
import StateDot from '@/shared/ui/StateDot'
import { AUTH_METHOD_LABELS } from './connectionProfileLabels'
import ConnectAccountDialog, { type ConnectTarget } from './ConnectAccountDialog'
import { accountStateLabel, secretFormLabel } from './connectedAccountLabels'
import { contentWidth, fontSize, iconSize } from '@/shared/theme/tokens'
import {
  NEW_LIBRARY_ROUTE,
  type AccountConnectedState,
  type NewPrivateLibraryState,
} from '@/shared/routes'
import { useMyCapabilities } from '@/shared/session/useMyCapabilities'
import { formatDate } from '@/shared/utils/formatDate'
import LoadError from '@/shared/ui/states/LoadError'
import LoadingState from '@/shared/ui/states/LoadingState'
import { errorMessage } from '@/shared/utils/errorMessage'

/** How far ahead of its end a consent is flagged, as the notification warns. */
const EXPIRY_WARNING_MS = 14 * 24 * 60 * 60 * 1000

function endsSoon(expiresAt: string | null | undefined): boolean {
  return expiresAt != null && new Date(expiresAt).getTime() - Date.now() <= EXPIRY_WARNING_MS
}

/** What connecting at the provider means, as the confirmation says it before leaving OPAA. */
const AUTHORIZE_CONSEQUENCE =
  'Sie werden zur Anmeldung beim Anbieter weitergeleitet und stimmen dort zu, dass opaa Inhalte Ihres Kontos für Ihre privaten Bibliotheken lesen darf. Danach kommen Sie auf diese Seite zurück. Ihre Inhalte und Ihren Kontonamen sehen nur Sie; wann ein Konto verbunden, neu verbunden oder getrennt wurde, steht unter einem Pseudonym statt Ihres Namens im Verbindungsprotokoll der Revision.'

function quotedNames(names: string[]): string {
  return names.map((name) => `„${name}“`).join(', ')
}

/** What disconnecting does, as the confirmation says it - the libraries first. */
function disconnectConsequence(account: ConnectedAccount): string {
  const parts = ['Ihre gespeicherten Zugangsdaten für diesen Zugang werden sofort gelöscht.']
  if (account.usedBy.length > 0) {
    const names = quotedNames(account.usedBy.map((library) => library.name))
    parts.push(
      account.usedBy.length === 1
        ? `Ihre Bibliothek ${names} ruht danach: Ihr Inhalt bleibt durchsuchbar, wird aber nicht mehr aktualisiert, bis Sie das Konto wieder verbinden.`
        : `Ihre Bibliotheken ${names} ruhen danach: Ihr Inhalt bleibt durchsuchbar, wird aber nicht mehr aktualisiert, bis Sie das Konto wieder verbinden.`,
    )
  } else {
    parts.push('Keine Ihrer Bibliotheken nutzt diese Verbindung.')
    if (!account.released) {
      parts.push(
        'Weil der Zugang für Sie nicht mehr freigegeben ist, können Sie danach hier kein Konto mehr verbinden.',
      )
    }
  }
  return parts.join(' ')
}

function signInLine(item: Pick<ConnectedAccount, 'secretForm' | 'authMethod'>): string {
  return item.secretForm ? secretFormLabel(item.secretForm) : AUTH_METHOD_LABELS[item.authMethod]
}

function UsedBy({ account }: { account: ConnectedAccount }) {
  if (account.usedBy.length === 0) return <>von keiner Ihrer Bibliotheken genutzt</>
  return (
    <>
      genutzt von{' '}
      {account.usedBy.map((library, index) => (
        <span key={library.id}>
          {index > 0 && ', '}
          <Link component={RouterLink} to={`/libraries/${library.id}`}>
            {library.name}
          </Link>
        </span>
      ))}
    </>
  )
}

/** The rest of the connection's facts, behind „Details“. */
function detailLine(account: ConnectedAccount, sourceTypeName: string): string {
  const parts = [`Quellart: ${sourceTypeName}`, `Anmeldung: ${signInLine(account)}`]
  if (account.state === 'DISCONNECTED') {
    parts.push('getrennt')
  } else {
    parts.push(`verbunden seit ${formatDate(account.connectedAt)}`)
    if (account.reconnectedAt) {
      parts.push(`zuletzt neu verbunden am ${formatDate(account.reconnectedAt)}`)
    }
  }
  if (account.expiresAt && !endsSoon(account.expiresAt)) {
    parts.push(`Zustimmung gültig bis ${formatDate(account.expiresAt)}`)
  }
  return parts.join(' · ')
}

function AccountItem({
  account,
  sourceTypeName,
  onConnect,
  onAuthorize,
  onDisconnect,
  disconnecting,
  authorizing,
}: {
  account: ConnectedAccount
  sourceTypeName: string
  onConnect: (target: ConnectTarget) => void
  onAuthorize: (profileId: string, name: string, reconnect: boolean) => void
  onDisconnect: (account: ConnectedAccount) => void
  disconnecting: boolean
  authorizing: boolean
}) {
  const [detailsOpen, setDetailsOpen] = useState(false)
  const detailsId = useId()
  const state = accountStateLabel(account.state)
  const disconnected = account.state === 'DISCONNECTED'
  const oauth = account.authMethod === 'OAUTH'
  const endingSoon = account.state === 'CONNECTED' && endsSoon(account.expiresAt)
  // A consent ending or ended makes „Neu verbinden“ the action the row asks for.
  const reconnectVariant = account.state === 'EXPIRED' || endingSoon ? 'outlined' : 'text'
  const ExpandIcon = detailsOpen ? ExpandLessIcon : ExpandMoreIcon
  return (
    <Box
      component="li"
      sx={{ py: 1.5, borderBottom: 1, borderColor: 'divider', listStyle: 'none' }}
      data-testid={`connected-account-${account.profileId}`}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          columnGap: 2,
          rowGap: 1,
          flexWrap: 'wrap',
        }}
      >
        <Box sx={{ minWidth: 0, flex: '1 1 18rem' }}>
          <Stack
            direction="row"
            spacing={1}
            useFlexGap
            sx={{ alignItems: 'center', flexWrap: 'wrap' }}
          >
            <Typography component="h3" sx={{ fontSize: fontSize.text, fontWeight: 600 }}>
              {account.profileName}
            </Typography>
            {endingSoon && account.expiresAt ? (
              <StateDot
                tone="warning"
                label={`Zustimmung endet am ${formatDate(account.expiresAt)}`}
              />
            ) : (
              <StateDot tone={state.tone} label={state.label} />
            )}
            {!account.released && <MetaBadge>Nicht mehr freigegeben</MetaBadge>}
            {!account.reconnectable && <StateDot tone="error" label="Zugang gesperrt" />}
          </Stack>
          <Typography component="div" sx={{ fontSize: fontSize.meta, color: 'text.secondary' }}>
            {account.accountLabel ? `Konto: ${account.accountLabel} · ` : ''}
            <UsedBy account={account} /> ·{' '}
            <Link
              component="button"
              type="button"
              underline="hover"
              aria-expanded={detailsOpen}
              aria-controls={detailsId}
              aria-label={`Details: ${account.profileName}`}
              onClick={() => setDetailsOpen((open) => !open)}
              sx={{ fontSize: fontSize.meta, verticalAlign: 'baseline' }}
            >
              Details
              <ExpandIcon sx={{ fontSize: iconSize.sm, verticalAlign: 'middle' }} />
            </Link>
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {account.secretForm && account.reconnectable && (
            <Button
              size="small"
              variant={reconnectVariant}
              aria-label={`Konto neu verbinden: ${account.profileName}`}
              onClick={() =>
                account.secretForm &&
                onConnect({
                  profileId: account.profileId,
                  name: account.profileName,
                  secretForm: account.secretForm,
                  accountLabel: account.accountLabel,
                  reconnect: true,
                })
              }
            >
              Neu verbinden
            </Button>
          )}
          {oauth && account.reconnectable && (
            <BusyButton
              size="small"
              variant={reconnectVariant}
              aria-label={`Konto beim Anbieter neu verbinden: ${account.profileName}`}
              busy={authorizing}
              busyAnnouncement="Weiterleitung zum Anbieter"
              onClick={() => onAuthorize(account.profileId, account.profileName, true)}
            >
              Neu verbinden
            </BusyButton>
          )}
          {!disconnected && (
            <BusyButton
              size="small"
              color="error"
              aria-label={`Verbindung trennen: ${account.profileName}`}
              busy={disconnecting}
              busyAnnouncement="Verbindung wird getrennt"
              onClick={() => onDisconnect(account)}
            >
              Trennen
            </BusyButton>
          )}
        </Stack>
      </Box>
      <Typography
        id={detailsId}
        hidden={!detailsOpen}
        sx={{ fontSize: fontSize.meta, color: 'text.secondary', mt: 0.5 }}
      >
        {detailLine(account, sourceTypeName)}
      </Typography>
      {account.notice && (
        <Typography sx={{ fontSize: fontSize.text, mt: 1 }} data-testid="connected-account-notice">
          {account.notice}
          {account.responsible ? ` Zuständig: ${account.responsible}.` : ''}
        </Typography>
      )}
      {!account.secretForm && !oauth && (
        <Typography sx={{ fontSize: fontSize.meta, color: 'text.secondary', mt: 1 }}>
          Diese Anmeldeart lässt sich hier noch nicht neu verbinden.
        </Typography>
      )}
    </Box>
  )
}

function ConnectableItem({
  profile,
  sourceTypeName,
  onConnect,
  onAuthorize,
  authorizing,
}: {
  profile: ConnectableProfile
  sourceTypeName: string
  onConnect: (target: ConnectTarget) => void
  onAuthorize: (profileId: string, name: string, reconnect: boolean) => void
  authorizing: boolean
}) {
  return (
    <Box
      component="li"
      sx={{
        py: 1.5,
        borderBottom: 1,
        borderColor: 'divider',
        listStyle: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 2,
        flexWrap: 'wrap',
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography component="h3" sx={{ fontSize: fontSize.text, fontWeight: 600 }}>
          {profile.name}
        </Typography>
        <Typography sx={{ fontSize: fontSize.meta, color: 'text.secondary' }}>
          Quellart: {sourceTypeName} · Anmeldung: {signInLine(profile)}
        </Typography>
      </Box>
      {profile.secretForm ? (
        <Button
          variant="contained"
          aria-label={`Konto verbinden: ${profile.name}`}
          onClick={() =>
            profile.secretForm &&
            onConnect({
              profileId: profile.profileId,
              name: profile.name,
              secretForm: profile.secretForm,
              reconnect: false,
            })
          }
        >
          Verbinden
        </Button>
      ) : profile.authMethod === 'OAUTH' ? (
        <BusyButton
          variant="contained"
          aria-label={`Konto beim Anbieter verbinden: ${profile.name}`}
          busy={authorizing}
          busyAnnouncement="Weiterleitung zum Anbieter"
          onClick={() => onAuthorize(profile.profileId, profile.name, false)}
        >
          Verbinden
        </BusyButton>
      ) : (
        <Typography sx={{ fontSize: fontSize.meta, color: 'text.secondary' }}>
          In dieser Version noch nicht verbindbar.
        </Typography>
      )}
    </Box>
  )
}

type ConnectedNow = AccountConnectedState['connectedAccount']

/**
 * What follows a successful connection: the private library the account is for, or later. Takes
 * the focus, since the button that started the connection has left its list.
 */
function ConnectedHint({
  connected,
  canCreateLibrary,
  onDismiss,
}: {
  connected: ConnectedNow
  canCreateLibrary: boolean
  onDismiss: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [connected.profileId])
  const state: NewPrivateLibraryState = {
    privateAccount: { profileId: connected.profileId, sourceType: connected.sourceType },
  }
  return (
    <Alert
      ref={ref}
      tabIndex={-1}
      role="status"
      severity="success"
      sx={{ mb: 3 }}
      data-testid="connected-account-hint"
    >
      <Box>
        Ihr Konto ist mit „{connected.profileName}“ verbunden.
        {canCreateLibrary ? ' Jetzt eine private Bibliothek damit anlegen?' : ''}
      </Box>
      {/* below the text, so it keeps its width on a narrow screen */}
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', mt: 1.5 }}>
        {/* a way to another page, so a link styled as the alert's action */}
        {canCreateLibrary && (
          <Button
            component={RouterLink}
            to={NEW_LIBRARY_ROUTE}
            state={state}
            size="small"
            color="inherit"
            variant="outlined"
          >
            Bibliothek anlegen
          </Button>
        )}
        <Button size="small" color="inherit" onClick={onDismiss}>
          Später
        </Button>
      </Stack>
    </Alert>
  )
}

/**
 * Whether the account was just connected for the first time: never reconnected and used by no
 * library yet. Only then is a private library the next step worth offering.
 */
function isFirstConnection(account: Pick<ConnectedAccount, 'reconnectedAt' | 'usedBy'>) {
  return !account.reconnectedAt && account.usedBy.length === 0
}

function connectedFrom(state: unknown): ConnectedNow | null {
  return (state as Partial<AccountConnectedState> | null)?.connectedAccount ?? null
}

/**
 * The caller's own connected accounts: what one is for, every existing connection as a compact row
 * with its further facts behind „Details“, the profiles she may connect anew, and who to ask when
 * one is missing. After a connection the tab offers the private library it is for. Connecting is
 * voluntary, so nothing here urges it; the administration sees only numbers.
 */
export default function ConnectedAccountsSection() {
  const location = useLocation()
  const navigate = useNavigate()
  const [overview, setOverview] = useState<ConnectedAccountsOverview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [target, setTarget] = useState<ConnectTarget | null>(null)
  const [disconnecting, setDisconnecting] = useState<string | null>(null)
  const [authorizing, setAuthorizing] = useState<string | null>(null)
  // Back from the provider, the callback page names the account just connected.
  const [connected, setConnected] = useState<ConnectedNow | null>(() =>
    connectedFrom(location.state),
  )
  const { isMissing } = useMyCapabilities()
  const sourceTypes = useSourceTypes()
  const sourceTypeName = (key: string) =>
    sourceTypes.sourceTypes.find((type) => type.type === key)?.displayName ?? key

  // The hint is taken once; reloading the page does not bring it back.
  useEffect(() => {
    if (connectedFrom(location.state)) {
      navigate(location.pathname, { replace: true, state: null })
    }
  }, [location.state, location.pathname, navigate])

  const load = useCallback(
    () =>
      listMyConnectedAccounts()
        .then((loaded) => {
          setOverview(loaded)
          setError(null)
        })
        .catch((err: unknown) => {
          setError(
            err instanceof Error
              ? err.message
              : 'Die verbundenen Konten konnten nicht geladen werden.',
          )
        }),
    [],
  )

  useEffect(() => {
    void load()
  }, [load])

  /** Leaves for the provider's consent in this tab; the provider returns to the callback page. */
  async function handleAuthorize(profileId: string, name: string, reconnect: boolean) {
    if (authorizing !== null) return
    const confirmed = await confirmAction({
      question: reconnect ? `Konto bei „${name}“ neu verbinden?` : `Konto bei „${name}“ verbinden?`,
      consequence: AUTHORIZE_CONSEQUENCE,
      confirmLabel: reconnect ? 'Neu verbinden' : 'Verbinden',
    })
    if (!confirmed) return
    setAuthorizing(profileId)
    // the callback page then returns to the accounts, not to a library consent left behind
    forgetConsentIntent()
    try {
      const started = await startAccountAuthorization(profileId)
      leaveFor(started.authorizationUrl)
    } catch (err: unknown) {
      notify(
        err instanceof Error && err.message
          ? err.message
          : 'Die Anmeldung beim Anbieter ließ sich nicht starten.',
        'error',
      )
      setAuthorizing(null)
    }
  }

  async function handleDisconnect(account: ConnectedAccount) {
    if (disconnecting !== null) return
    const confirmed = await confirmAction({
      question: `Verbindung zu „${account.profileName}“ trennen?`,
      consequence: disconnectConsequence(account),
      confirmLabel: 'Trennen',
      tone: 'danger',
    })
    if (!confirmed) return
    setDisconnecting(account.profileId)
    try {
      await disconnectMyAccount(account.profileId)
      notify(`Die Verbindung zu „${account.profileName}“ ist getrennt.`, 'success')
    } catch (err: unknown) {
      // 404: already disconnected, e.g. from another tab - the wish is fulfilled
      if (apiErrorStatus(err) === 404) {
        notify(`Die Verbindung zu „${account.profileName}“ ist getrennt.`, 'success')
      } else {
        notify(errorMessage(err, 'Die Verbindung konnte nicht getrennt werden.'), 'error')
      }
    }
    if (connected?.profileId === account.profileId) setConnected(null)
    await load()
    setDisconnecting(null)
  }

  return (
    // compact rows keep name and actions in one glance, as on a detail page
    <Box sx={{ maxWidth: contentWidth.detail }}>
      <Typography sx={{ fontSize: fontSize.text, color: 'text.secondary', mb: 3 }}>
        Ein verbundenes Konto brauchen Sie nur, wenn opaa Dokumente aus Ihrem eigenen Konto bei
        einem Anbieter durchsuchen soll, in einer privaten Bibliothek; alles andere in opaa
        funktioniert ohne. Ob Sie ein Konto verbinden, entscheiden Sie selbst.
      </Typography>
      {connected && (
        <ConnectedHint
          connected={connected}
          canCreateLibrary={!isMissing('CREATE_CONNECTOR_LIBRARY')}
          onDismiss={() => setConnected(null)}
        />
      )}
      {error && (
        <LoadError
          message="Verbundene Konten konnten nicht geladen werden."
          detail={error}
          onRetry={() => void load()}
        />
      )}
      {overview === null ? (
        !error && <LoadingState shape="rows" count={2} />
      ) : (
        <>
          {overview.accounts.length === 0 ? (
            <Typography sx={{ fontSize: fontSize.text, mb: 4 }}>
              Sie haben kein Konto verbunden.
            </Typography>
          ) : (
            <PageSection title="Ihre Konten">
              <Box component="ul" sx={{ m: 0, p: 0 }} aria-label="Ihre verbundenen Konten">
                {overview.accounts.map((account) => (
                  <AccountItem
                    key={account.profileId}
                    account={account}
                    sourceTypeName={sourceTypeName(account.sourceType)}
                    onConnect={setTarget}
                    onAuthorize={(id, name, reconnect) => void handleAuthorize(id, name, reconnect)}
                    onDisconnect={(item) => void handleDisconnect(item)}
                    disconnecting={disconnecting === account.profileId}
                    authorizing={authorizing === account.profileId}
                  />
                ))}
              </Box>
            </PageSection>
          )}

          {/* Only what the person can connect now; nothing is said about what is not offered. */}
          {overview.connectable.length > 0 && (
            <PageSection title="Konto verbinden">
              <Box component="ul" sx={{ m: 0, p: 0 }} aria-label="Zugänge zum Verbinden">
                {overview.connectable.map((profile) => (
                  <ConnectableItem
                    key={profile.profileId}
                    profile={profile}
                    sourceTypeName={sourceTypeName(profile.sourceType)}
                    onConnect={setTarget}
                    onAuthorize={(id, name, reconnect) => void handleAuthorize(id, name, reconnect)}
                    authorizing={authorizing === profile.profileId}
                  />
                ))}
              </Box>
            </PageSection>
          )}

          <Typography
            sx={{ fontSize: fontSize.meta, color: 'text.secondary' }}
            data-testid="connected-accounts-missing"
          >
            <Box component="span" sx={{ fontWeight: 600 }}>
              Warum fehlt mein Zugang?
            </Box>{' '}
            {overview.missingAccess.text} Zuständig: {overview.missingAccess.responsible}.
          </Typography>
        </>
      )}

      {target && (
        <ConnectAccountDialog
          key={target.profileId}
          target={target}
          onClose={() => setTarget(null)}
          onConnected={(account) => {
            const reconnect = target.reconnect
            setTarget(null)
            void load()
            if (reconnect || !isFirstConnection(account)) {
              notify(`Ihr Konto ist mit „${account.profileName}“ verbunden.`, 'success')
              return
            }
            setConnected({
              profileId: account.profileId,
              profileName: account.profileName,
              sourceType: account.sourceType,
            })
          }}
        />
      )}
    </Box>
  )
}
