import { useEffect, useState } from 'react'
import Accordion from '@mui/material/Accordion'
import AccordionDetails from '@mui/material/AccordionDetails'
import AccordionSummary from '@mui/material/AccordionSummary'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Divider from '@mui/material/Divider'
import FormControlLabel from '@mui/material/FormControlLabel'
import Stack from '@mui/material/Stack'
import Switch from '@mui/material/Switch'
import Typography from '@mui/material/Typography'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import CreateGroupDialog from './CreateGroupDialog'
import FormField from '@/shared/ui/form/FormField'
import CreateButton from '@/shared/ui/CreateButton'
import MetaBadge from '@/shared/ui/MetaBadge'
import SectionHead from '@/shared/ui/SectionHead'
import GroupStewardsSection from './GroupStewardsSection'
import { PermissionTransferDialog } from '@/features/succession'
import {
  SubjectFormRow,
  USER_CHOICE_MISSING,
  UserPicker,
  useRequiredChoice,
} from '@/features/principal'
import { confirmGroupDeactivation } from './groupDeactivation'
import { GROUP_DELETE_CONSEQUENCE } from './groupListLabels'
import type { GroupListResponse, UserSummary } from '@/shared/api/types'
import { confirmAction } from '@/shared/stores/confirmStore'
import { useAuthStore } from '@/shared/session/authStore'
import { useGroupStore } from '../stores/groupStore'
import { useMyCapabilities } from '@/shared/session/useMyCapabilities'
import { capabilityMissingMessage } from '@/shared/utils/labels'
import EmptyState from '@/shared/ui/states/EmptyState'
import LoadError from '@/shared/ui/states/LoadError'
import LoadingState from '@/shared/ui/states/LoadingState'
import { fontSize, readingWidth } from '@/shared/theme/tokens'
import { errorMessage } from '@/shared/utils/errorMessage'

function StewardedGroupCard({ group }: { group: GroupListResponse }) {
  const currentUserId = useAuthStore((s) => s.user?.id)
  const details = useGroupStore((s) => s.groupDetails[group.id])
  const loadGroupDetails = useGroupStore((s) => s.loadGroupDetails)
  const renameGroup = useGroupStore((s) => s.renameGroup)
  const deleteExistingGroup = useGroupStore((s) => s.deleteExistingGroup)
  const addMember = useGroupStore((s) => s.addMember)
  const removeMember = useGroupStore((s) => s.removeMember)
  const changeRelease = useGroupStore((s) => s.changeRelease)
  const changeDeactivation = useGroupStore((s) => s.changeDeactivation)

  const [expanded, setExpanded] = useState(false)
  const [draft, setDraft] = useState<{ groupId: string | null; name: string; description: string }>(
    {
      groupId: null,
      name: '',
      description: '',
    },
  )
  const [selectedUser, setSelectedUser] = useState<UserSummary | null>(null)
  const memberChoice = useRequiredChoice(USER_CHOICE_MISSING)
  const [error, setError] = useState<string | null>(null)

  const name = draft.groupId === group.id ? draft.name : group.name
  const description = draft.groupId === group.id ? draft.description : (group.description ?? '')
  const members = details?.members ?? []
  const stewards = details?.stewards ?? group.stewards

  useEffect(() => {
    if (expanded && !details) {
      void loadGroupDetails(group.id)
    }
  }, [expanded, details, group.id, loadGroupDetails])

  async function run(action: () => Promise<void>, fallback: string) {
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(errorMessage(err, fallback))
    }
  }

  return (
    // The summary is the group's heading below the page title (MUI's heading slot, h3 by default).
    <Accordion
      expanded={expanded}
      onChange={(_event, isExpanded) => setExpanded(isExpanded)}
      slotProps={{ heading: { component: 'h2' } }}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        {/* Name, badges and count wrap onto further lines on a phone instead of overflowing. */}
        <Stack
          direction="row"
          spacing={1.5}
          useFlexGap
          sx={{ alignItems: 'center', flexGrow: 1, flexWrap: 'wrap', rowGap: 0.5, minWidth: 0 }}
        >
          <Typography
            component="span"
            sx={{ fontSize: fontSize.text, fontWeight: 600, overflowWrap: 'anywhere' }}
          >
            {group.name}
          </Typography>
          {group.protectedGroup && <MetaBadge>geschützt</MetaBadge>}
          <MetaBadge>{group.releasedForUse ? 'freigegeben' : 'nicht freigegeben'}</MetaBadge>
          {group.deactivated && <MetaBadge>deaktiviert</MetaBadge>}
          <Typography
            component="span"
            sx={{
              fontSize: fontSize.text,
              color: 'text.secondary',
              ml: 'auto',
              mr: 1,
              whiteSpace: 'nowrap',
            }}
          >
            {group.memberCount} {group.memberCount === 1 ? 'Mitglied' : 'Mitglieder'}
          </Typography>
        </Stack>
      </AccordionSummary>
      <AccordionDetails>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        <Stack spacing={2} sx={{ mb: 2 }}>
          <Box>
            <FormField
              label="Name der Gruppe"
              id={`my-group-${group.id}-name`}
              fullWidth
              value={name}
              onChange={(e) => setDraft({ groupId: group.id, name: e.target.value, description })}
              size="small"
            />
          </Box>
          <Box>
            <FormField
              label="Beschreibung"
              id={`my-group-${group.id}-description`}
              fullWidth
              value={description}
              onChange={(e) => setDraft({ groupId: group.id, name, description: e.target.value })}
              multiline
              size="small"
            />
          </Box>
          <Stack direction="row" spacing={1}>
            <Button
              variant="contained"
              size="small"
              onClick={() =>
                void run(
                  () => renameGroup(group.id, name.trim(), description.trim()),
                  'Aktualisierung fehlgeschlagen',
                )
              }
            >
              Speichern
            </Button>
            <Button
              color="error"
              variant="outlined"
              size="small"
              onClick={async () => {
                const confirmed = await confirmAction({
                  question: `„${group.name}“ löschen?`,
                  consequence: GROUP_DELETE_CONSEQUENCE,
                  confirmLabel: 'Löschen',
                  tone: 'danger',
                })
                if (!confirmed) return
                await run(() => deleteExistingGroup(group.id), 'Löschen fehlgeschlagen')
              }}
            >
              Gruppe löschen
            </Button>
          </Stack>
        </Stack>

        <Divider sx={{ mb: 2 }} />

        <SectionHead>Sichtbarkeit</SectionHead>
        <Stack spacing={0.5} sx={{ mb: 2 }}>
          <FormControlLabel
            control={
              <Switch
                checked={group.releasedForUse}
                onChange={(e) =>
                  void run(
                    () => changeRelease(group.id, e.target.checked),
                    'Die Freigabe konnte nicht geändert werden',
                  )
                }
              />
            }
            label="Zur Verwendung freigeben"
          />
          <Typography sx={{ fontSize: fontSize.text, color: 'text.secondary' }}>
            Erst freigegeben kann jemand anderes diese Gruppe berechtigen. Name und Herkunft werden
            damit für alle sichtbar, denen die Gruppe zur Auswahl steht.
          </Typography>
        </Stack>

        <Divider sx={{ mb: 2 }} />

        <SectionHead>Wirkung</SectionHead>
        <Stack spacing={1} sx={{ mb: 2, alignItems: 'flex-start' }}>
          <Typography sx={{ fontSize: fontSize.text, color: 'text.secondary' }}>
            {group.deactivated
              ? 'Die Gruppe ist deaktiviert und wirkt zurzeit für niemanden. Ihre Freigaben, Space-Mitgliedschaften und Anlegerechte sind gespeichert und gelten mit dem Reaktivieren wieder.'
              : 'Eine deaktivierte Gruppe wirkt vorübergehend für niemanden – etwa bei einem ruhenden Projekt. Alles bleibt gespeichert und gilt mit dem Reaktivieren wieder.'}
          </Typography>
          <Button
            variant="outlined"
            size="small"
            onClick={() =>
              void confirmGroupDeactivation(group, (deactivated) =>
                changeDeactivation(group.id, deactivated),
              )
            }
          >
            {group.deactivated ? 'Reaktivieren' : 'Deaktivieren'}
          </Button>
        </Stack>

        <Divider sx={{ mb: 2 }} />

        <GroupStewardsSection
          groupId={group.id}
          groupName={group.name}
          stewards={stewards}
          currentUserId={currentUserId}
        />

        <Divider sx={{ my: 2 }} />

        <SectionHead>Mitglieder</SectionHead>
        <Stack spacing={1}>
          {members.length === 0 && (
            <Typography sx={{ fontSize: fontSize.text, color: 'text.secondary' }}>
              Diese Gruppe hat noch keine Mitglieder.
            </Typography>
          )}
          {members.map((member) => (
            <Box
              key={member.userId}
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1,
              }}
            >
              <Typography
                variant="body2"
                sx={member.displayName ? undefined : { fontFamily: 'monospace' }}
              >
                {member.displayName ?? member.userId}
              </Typography>
              <Button
                color="error"
                size="small"
                onClick={() =>
                  void run(
                    () => removeMember(group.id, member.userId),
                    'Entfernen des Mitglieds fehlgeschlagen',
                  )
                }
              >
                Entfernen
              </Button>
            </Box>
          ))}
          <Box sx={{ pt: 1 }}>
            <SubjectFormRow
              picker={
                <UserPicker
                  ariaLabel="Person suchen"
                  placeholder="Person suchen …"
                  value={selectedUser}
                  onChange={(next) => {
                    memberChoice.clear()
                    setSelectedUser(next)
                  }}
                  errorText={memberChoice.errorText}
                  inputRef={memberChoice.inputRef}
                  grow
                  excludedUserIds={members.map((member) => member.userId)}
                />
              }
              action={
                // „Speichern“ above is the card's primary action.
                <Button
                  variant="outlined"
                  onClick={async () => {
                    if (!memberChoice.check(Boolean(selectedUser)) || !selectedUser) return
                    await run(
                      () => addMember(group.id, selectedUser.id),
                      'Mitglied konnte nicht hinzugefügt werden',
                    )
                    setSelectedUser(null)
                  }}
                >
                  Hinzufügen
                </Button>
              }
            />
          </Box>
        </Stack>
      </AccordionDetails>
    </Accordion>
  )
}

/**
 * „Meine Gruppen" (ADR-0036 Entscheidung 4): the internal groups the own account is
 * responsible for — with the visible way out „Verantwortung abgeben". Creating requires the
 * creation right „Interne Gruppen anlegen"; if it is missing, the page explains that instead of
 * hiding the button.
 */
export default function MyGroupsSection() {
  const groups = useGroupStore((s) => s.groups)
  const isLoading = useGroupStore((s) => s.isLoading)
  const error = useGroupStore((s) => s.error)
  const loadGroups = useGroupStore((s) => s.loadGroups)
  const currentUser = useAuthStore((s) => s.user)
  const { isMissing } = useMyCapabilities()
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [handoverOpen, setHandoverOpen] = useState(false)

  const missingCapability = isMissing('CREATE_INTERNAL_GROUP')

  useEffect(() => {
    void loadGroups('STEWARDED')
  }, [loadGroups])

  return (
    <Box>
      <CreateButton disabled={missingCapability} onClick={() => setCreateDialogOpen(true)}>
        Gruppe anlegen
      </CreateButton>
      <Stack spacing={1.5} sx={{ alignItems: 'flex-start', mb: 2 }}>
        <Typography
          sx={{ fontSize: fontSize.text, color: 'text.secondary', maxWidth: readingWidth }}
        >
          Gruppen, für die Sie verantwortlich sind. Sie pflegen deren Mitglieder, geben sie zur
          Verwendung frei und geben die Verantwortung ab, wenn Sie die Aufgabe wechseln.
        </Typography>
        {/* Handing over responsibility is a step of its own (ADR-0036, Entscheidung 4/10): no
           automatism, but a visible way out on a change of duties. */}
        <Button variant="outlined" disabled={!currentUser} onClick={() => setHandoverOpen(true)}>
          Verantwortung und Eigentum abgeben
        </Button>
      </Stack>

      {missingCapability && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {capabilityMissingMessage('CREATE_INTERNAL_GROUP')}
        </Alert>
      )}

      {error && (isLoading || groups.length > 0) && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {isLoading ? (
        <LoadingState shape="rows" count={2} />
      ) : error && groups.length === 0 ? (
        <LoadError
          message="Ihre Gruppen konnten nicht geladen werden."
          detail={error}
          onRetry={() => void loadGroups('STEWARDED')}
        />
      ) : groups.length === 0 ? (
        <EmptyState
          message="Noch keine Gruppen in Ihrer Verantwortung."
          action={
            missingCapability ? undefined : (
              <CreateButton placement="empty" onClick={() => setCreateDialogOpen(true)}>
                Gruppe anlegen
              </CreateButton>
            )
          }
        />
      ) : (
        <Stack spacing={1}>
          {groups.map((group) => (
            <StewardedGroupCard key={group.id} group={group} />
          ))}
        </Stack>
      )}

      <CreateGroupDialog
        open={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
        onCreated={() => setCreateDialogOpen(false)}
      />

      {handoverOpen && currentUser && (
        <PermissionTransferDialog
          open
          onClose={() => setHandoverOpen(false)}
          source={{
            type: 'USER',
            id: currentUser.id,
            name: currentUser.displayName ?? 'Ihr Konto',
          }}
          targetKinds={['USER']}
          scopes={['STEWARDSHIP', 'OWNERSHIP']}
          intro="Die Verantwortung für Ihre internen Gruppen und Ihr Eigentum an Objekten gehen an die gewählte Person. Ihre eigenen Berechtigungen und Space-Mitgliedschaften bleiben unberührt — sie sind weder übertragbar noch Teil der Vorschau."
          onTransferred={() => void loadGroups('STEWARDED')}
        />
      )}
    </Box>
  )
}
