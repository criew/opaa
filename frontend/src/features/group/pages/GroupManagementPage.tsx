import { useEffect, useState } from 'react'
import Box from '@mui/material/Box'
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined'
import type { GroupListResponse } from '@/shared/api/types'
import { useGroupAdminListStore } from '../stores/groupAdminListStore'
import AreaPageCount from '@/shared/ui/AreaPageCount'
import AreaPageHeader from '@/shared/ui/AreaPageHeader'
import CreateButton from '@/shared/ui/CreateButton'
import CreateGroupDialog from '../components/CreateGroupDialog'
import { PendingPlanHint } from '@/features/directory-sync'
import GroupEditDialog from '../components/GroupEditDialog'
import GroupFilterBar from '../components/GroupFilterBar'
import GroupList from '../components/GroupList'
import GroupMembersDialog from '../components/GroupMembersDialog'
import { PermissionTransferDialog } from '@/features/succession'
import { contentWidth } from '@/shared/theme/tokens'

/**
 * The group administration: head, primary action, filter bar, table with row menu and dialogs.
 * The member list loads only in the dialog „Mitglieder", as its retrieval by the system
 * administration is an audit event (ADR-0036, Entscheidungen 2, 4 and 9).
 */
export default function GroupManagementPage() {
  const loadGroups = useGroupAdminListStore((s) => s.loadGroups)
  const total = useGroupAdminListStore((s) => s.total)
  const overallTotal = useGroupAdminListStore((s) => s.overallTotal)
  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState<GroupListResponse | null>(null)
  const [members, setMembers] = useState<GroupListResponse | null>(null)
  const [transfer, setTransfer] = useState<GroupListResponse | null>(null)

  useEffect(() => {
    void loadGroups()
  }, [loadGroups])

  // An act can move a group out of the filter or change counts, so closing a dialog reloads.
  function closeAndReload(close: () => void) {
    close()
    void loadGroups()
  }

  return (
    <Box sx={{ flexGrow: 1, p: { xs: 2.5, md: 5 }, overflowY: 'auto' }}>
      <Box sx={{ maxWidth: contentWidth.list }}>
        <AreaPageHeader
          icon={GroupsOutlinedIcon}
          title="Gruppen"
          description="Alle Gruppen der Organisation. Interne Gruppen pflegen Sie hier, bei Gruppen eines Identitätsanbieters oder Verzeichnisses nur den Schutz."
          action={<CreateButton onClick={() => setCreateOpen(true)}>Gruppe anlegen</CreateButton>}
        />

        {/* Hint flush with the table, here a waiting directory plan. */}
        <Box sx={{ minWidth: 0, mb: 1.5, '&:empty': { display: 'none' } }}>
          <PendingPlanHint />
        </Box>
        <GroupFilterBar />
        {overallTotal !== null && (
          <AreaPageCount total={overallTotal} filtered={total} unit={['Gruppe', 'Gruppen']} />
        )}
        <GroupList
          onEdit={setEditing}
          onMembers={setMembers}
          onTransfer={setTransfer}
          onDeleted={() => void loadGroups()}
          onChanged={() => void loadGroups()}
          createAction={
            <CreateButton placement="empty" onClick={() => setCreateOpen(true)}>
              Gruppe anlegen
            </CreateButton>
          }
        />

        <GroupEditDialog group={editing} onClose={() => closeAndReload(() => setEditing(null))} />
        <GroupMembersDialog
          group={members}
          onClose={() => closeAndReload(() => setMembers(null))}
        />
        {transfer && (
          <PermissionTransferDialog
            open
            onClose={() => setTransfer(null)}
            source={{ type: 'GROUP', id: transfer.id, name: transfer.name }}
            targetKinds={['GROUP']}
            scopes={['ASSET_GRANTS', 'SPACE_MEMBERSHIPS', 'CAPABILITIES', 'OWNERSHIP']}
            intro={`Die gewählten Rechte von „${transfer.name}“ gehen in einem Vorgang an die Zielgruppe. Mitgliedschaften der Gruppe werden dabei nicht verschoben.`}
            onTransferred={() => void loadGroups()}
          />
        )}
        <CreateGroupDialog
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          onCreated={() => closeAndReload(() => setCreateOpen(false))}
        />
      </Box>
    </Box>
  )
}
