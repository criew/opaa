import { useEffect, useRef, useState } from 'react'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import type { GroupMemberDisclosureResponse } from '@/shared/api/types'
import { TextAction } from '@/shared/ui/DetailSection'
import { fontSize } from '@/shared/theme/tokens'
import LoadError from '@/shared/ui/states/LoadError'
import LoadingState from '@/shared/ui/states/LoadingState'
import { errorMessage } from '@/shared/utils/errorMessage'

/** How many names a page brings — the same default as in the service. */
const PAGE_SIZE = 50

interface GroupMembersDisclosureProps {
  /**
   * How the group is named in the accessible names, after the visible words. The caller chooses it so that it does not
   * read out the raw identifier for a nameless row.
   */
  groupLabel: string
  /** Loads a page; called only on explicit request, never while rendering. */
  load: (offset: number, limit: number) => Promise<GroupMemberDisclosureResponse>
  /**
   * The request has already been made (e.g. via a row menu): the first page loads at once, and
   * „Mitglieder ausblenden" reports via `onHide` instead of showing its own trigger.
   */
  requested?: boolean
  onHide?: () => void
}

/**
 * „Mitglieder anzeigen" on a group's row (ADR-0036 Entscheidung 9): whoever granted the group
 * a right on this object sees to whom. Loading happens **only on explicit
 * request** — a member list is a statement about persons and is not built as a by-product
 * of an overview.
 *
 * <p>What the response withholds — for a protected group — is decided by the service; here
 * is only how it is explained.
 */
export default function GroupMembersDisclosure({
  groupLabel,
  load,
  requested = false,
  onHide,
}: GroupMembersDisclosureProps) {
  const [disclosure, setDisclosure] = useState<GroupMemberDisclosureResponse | null>(null)
  const [isLoading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // An empty next page is the end, even when the total count is still higher: between two
  // clicks the group can shrink, and otherwise the trigger would stay clickable forever without
  // ever loading anything.
  const [reachedEnd, setReachedEnd] = useState(false)

  async function loadPage(offset: number) {
    setLoading(true)
    setError(null)
    try {
      const next = await load(offset, PAGE_SIZE)
      if (offset > 0 && next.members.length === 0) setReachedEnd(true)
      setDisclosure((current) =>
        current && offset > 0 ? { ...next, members: [...current.members, ...next.members] } : next,
      )
    } catch (err) {
      setError(errorMessage(err, 'Die Mitglieder konnten nicht geladen werden.'))
    } finally {
      setLoading(false)
    }
  }

  // A ref, not state: StrictMode runs the effect twice, and every retrieval by the system role is
  // an audit event.
  const requestedLoadStarted = useRef(false)
  useEffect(() => {
    if (!requested || requestedLoadStarted.current) return
    requestedLoadStarted.current = true
    void loadPage(0)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per mount, on the expressed wish
  }, [requested])

  if (!requested && !disclosure && !isLoading && !error) {
    return (
      <TextAction
        sx={{ alignSelf: 'flex-start' }}
        aria-label={`Mitglieder anzeigen (Gruppe „${groupLabel}“)`}
        onClick={() => void loadPage(0)}
      >
        Mitglieder anzeigen
      </TextAction>
    )
  }

  const total = disclosure?.activeMemberCount ?? null
  const shown = disclosure?.members.length ?? 0
  const hasMore = total !== null && shown < total && !reachedEnd

  return (
    <Stack spacing={0.25} sx={{ mt: 0.5 }}>
      {error && (
        <LoadError
          message="Die Mitglieder konnten nicht geladen werden."
          detail={error}
          onRetry={() => void loadPage(shown)}
        />
      )}
      {isLoading && !disclosure && <LoadingState shape="lines" count={3} />}
      {disclosure?.protectedGroup ? (
        <Typography sx={{ fontSize: fontSize.meta }}>
          {disclosure.responsible.length > 0
            ? `Geschützte Gruppe — die Mitglieder werden nicht genannt. Verantwortlich: ${disclosure.responsible.join(', ')}`
            : 'Geschützte Gruppe — die Mitglieder werden nicht genannt. Auskunft gibt die Systemverwaltung.'}
        </Typography>
      ) : (
        disclosure && (
          <>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {total === 0
                ? 'Diese Gruppe erreicht derzeit kein aktives Konto.'
                : `${shown} von ${total} aktiven Konten`}
            </Typography>
            <Stack component="ul" spacing={0.25} sx={{ m: 0, pl: 2.5 }}>
              {disclosure.members.map((member) => (
                <Typography component="li" key={member.userId} sx={{ fontSize: fontSize.text }}>
                  {member.displayName ?? member.userId}
                </Typography>
              ))}
            </Stack>
            {hasMore && (
              <TextAction
                sx={{ alignSelf: 'flex-start' }}
                aria-label={`Weitere anzeigen (Gruppe „${groupLabel}“)`}
                disabled={isLoading}
                onClick={() => void loadPage(shown)}
              >
                Weitere anzeigen
              </TextAction>
            )}
          </>
        )
      )}
      {(disclosure || error) && (
        <TextAction
          sx={{ alignSelf: 'flex-start' }}
          aria-label={`Mitglieder ausblenden (Gruppe „${groupLabel}“)`}
          onClick={() => {
            setDisclosure(null)
            setError(null)
            setReachedEnd(false)
            onHide?.()
          }}
        >
          Mitglieder ausblenden
        </TextAction>
      )}
    </Stack>
  )
}
