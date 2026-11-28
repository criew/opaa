import { useEffect, useState } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined'
import AreaPageHeader from '@/shared/ui/AreaPageHeader'
import AdminList, { ListText, RowDecision } from '@/shared/ui/list/AdminList'
import EmptyState from '@/shared/ui/states/EmptyState'
import LoadError from '@/shared/ui/states/LoadError'
import LoadingState from '@/shared/ui/states/LoadingState'
import { useAuthStore } from '@/shared/session/authStore'
import { notify } from '@/shared/stores/notificationStore'
import { useRecentLoginGate } from '@/shared/session/useRecentLoginGate'
import type { AuditorRoleRequestResponse } from '@/shared/api/types'
import { contentWidth } from '@/shared/theme/tokens'
import {
  confirmAuditorRoleRequest,
  declineAuditorRoleRequest,
  listAuditorRoleRequests,
} from '../api/auditorRoleRequestApi'
import AuditorSetupLinkDialog, { type AuditorSetupLink } from '../components/AuditorSetupLinkDialog'
import { formatDate, formatDateTime } from '@/shared/utils/formatDate'
import { errorMessage } from '@/shared/utils/errorMessage'

function personOf(request: AuditorRoleRequestResponse): string {
  return request.displayName ?? request.email ?? 'Unbenanntes Konto'
}

function changedOn(iso: string): string {
  return formatDate(iso)
}

/**
 * The requests for the role Revision, asked by the system administration or by the roles claim of
 * an identity provider. Neither grants the role alone: it takes effect only once a person of the
 * revision confirms here, so that the administration never reads the audit log through an account
 * of its own. The link that sets the password of a confirmed local account is shown here once.
 */
export default function AuditorRoleRequestsPage() {
  const isAuditor = useAuthStore((s) => s.user?.systemRole === 'AUDITOR')
  const [requests, setRequests] = useState<AuditorRoleRequestResponse[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [setupLink, setSetupLink] = useState<AuditorSetupLink | null>(null)
  const gate = useRecentLoginGate(
    'Die Rolle Revision zu vergeben, verlangt eine gerade bestätigte Anmeldung. Bitte bestätigen Sie Ihre Anmeldung.',
  )

  const [reloads, setReloads] = useState(0)

  useEffect(() => {
    if (!isAuditor) return
    let cancelled = false
    listAuditorRoleRequests()
      .then((open) => {
        if (!cancelled) {
          setRequests(open)
          setLoadError(null)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(errorMessage(err, ''))
      })
    return () => {
      cancelled = true
    }
  }, [isAuditor, reloads])

  async function decide(
    request: AuditorRoleRequestResponse,
    confirm: boolean,
    afterConfirmation = false,
  ): Promise<void> {
    setBusyId(request.id)
    try {
      if (confirm) {
        const url = await confirmAuditorRoleRequest(request.id)
        gate.settled()
        notify(`„${personOf(request)}“ hat jetzt die Rolle Revision.`, 'success')
        if (url) setSetupLink({ person: personOf(request), email: request.email, url })
      } else {
        await declineAuditorRoleRequest(request.id)
        notify(`Der Antrag für „${personOf(request)}“ ist abgelehnt.`, 'success')
      }
      setError(null)
      setReloads((count) => count + 1)
    } catch (err: unknown) {
      const refused = confirm
        ? gate.refusal(err, () => void decide(request, true, true), afterConfirmation)
        : null
      if (refused === null) {
        setError(errorMessage(err, 'Der Antrag konnte nicht entschieden werden.'))
      } else if (refused) {
        setError(refused)
      }
    } finally {
      setBusyId(null)
    }
  }

  if (!isAuditor) {
    return (
      <Box sx={{ flexGrow: 1, p: { xs: 2.5, md: 5 }, overflowY: 'auto' }}>
        <Alert severity="info">Rollenanträge entscheidet die Revision.</Alert>
      </Box>
    )
  }

  return (
    <Box sx={{ flexGrow: 1, p: { xs: 2.5, md: 5 }, overflowY: 'auto' }}>
      <Box sx={{ maxWidth: contentWidth.list }}>
        <AreaPageHeader
          icon={HowToRegOutlinedIcon}
          title="Rollenanträge"
          description="Weder die Systemverwaltung noch ein Identitätsanbieter kann die Rolle Revision allein vergeben. Sie wird erst wirksam, wenn eine Person der Revision hier bestätigt. Ein lokales Konto verliert dabei sein Passwort; den Link für ein neues zeigt die Bestätigung einmalig Ihnen an, Sie übergeben ihn der Person."
        />

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {requests === null && loadError === null && <LoadingState shape="rows" />}

        {requests !== null && requests.length === 0 && (
          <EmptyState message="Es liegt kein Antrag vor." />
        )}

        {requests !== null && requests.length > 0 && (
          <AdminList
            label="Offene Anträge auf die Rolle Revision"
            rows={requests}
            rowKey={(request) => request.id}
            rowLabel={personOf}
            minWidth={860}
            columns={[
              {
                id: 'person',
                head: 'Person',
                width: '20%',
                cell: (request) => (
                  <>
                    <ListText strong>{personOf(request)}</ListText>
                    {request.localAccount && <ListText secondary>Lokales Konto</ListText>}
                  </>
                ),
              },
              {
                id: 'email',
                head: 'Adresse',
                cell: (request) => (
                  <>
                    <ListText>{request.email ?? '—'}</ListText>
                    {request.emailChangedByAdministrationAt && (
                      <ListText secondary>
                        {`Von der Systemverwaltung geändert am ${changedOn(request.emailChangedByAdministrationAt)} – mit der Person prüfen`}
                      </ListText>
                    )}
                  </>
                ),
              },
              {
                id: 'requestedBy',
                head: 'Beantragt von',
                width: 136,
                cell: (request) => request.requestedByDisplayName ?? 'Gelöschtes Konto',
              },
              {
                id: 'requestedAt',
                head: 'Beantragt am',
                width: 152,
                cell: (request) => formatDateTime(request.requestedAt),
              },
            ]}
            actionsWidth={232}
            rowActions={(request) => (
              <RowDecision
                disabled={busyId !== null}
                accept={{
                  verb: 'Bestätigen',
                  label: `Antrag für ${personOf(request)} bestätigen`,
                  onClick: () => void decide(request, true),
                }}
                decline={{
                  verb: 'Ablehnen',
                  label: `Antrag für ${personOf(request)} ablehnen`,
                  onClick: () => void decide(request, false),
                }}
              />
            )}
          />
        )}

        {loadError !== null && (
          <LoadError
            message="Die Anträge konnten nicht geladen werden."
            detail={loadError}
            onRetry={() => {
              setLoadError(null)
              setReloads((count) => count + 1)
            }}
          />
        )}
      </Box>
      <AuditorSetupLinkDialog link={setupLink} onClose={() => setSetupLink(null)} />
      {gate.dialog}
    </Box>
  )
}
