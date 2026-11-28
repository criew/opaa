import { useState } from 'react'
import Alert from '@mui/material/Alert'
import Divider from '@mui/material/Divider'
import type { UserSummary } from '@/shared/api/types'
import { useAuthStore } from '@/shared/session/authStore'
import { useGroupStore } from '../stores/groupStore'
import GroupFormFields, { type GroupFormValues } from './GroupFormFields'
import InitialStewardsSection from './InitialStewardsSection'
import FormDialog from '@/shared/ui/dialog/FormDialog'
import { errorMessage } from '@/shared/utils/errorMessage'

interface CreateGroupDialogProps {
  open: boolean
  onClose: () => void
  onCreated: () => void
}

const EMPTY_VALUES: GroupFormValues = {
  name: '',
  description: '',
  released: false,
  protectedGroup: false,
}

const NAME_MISSING = 'Bitte einen Namen angeben.'

/**
 * „Gruppe anlegen“, built like the „Bearbeiten“ dialog: the same fields for name,
 * description, sharing and protection, below them the stewards - here as a draft that
 * „Anlegen“ adopts in one step.
 */
export default function CreateGroupDialog({ open, onClose, onCreated }: CreateGroupDialogProps) {
  // Mounted only while open: every opening starts from an empty draft.
  if (!open) return null
  return <CreateGroupDialogContent onClose={onClose} onCreated={onCreated} />
}

function CreateGroupDialogContent({ onClose, onCreated }: Omit<CreateGroupDialogProps, 'open'>) {
  const user = useAuthStore((s) => s.user)
  const isSystemAdmin = user?.systemRole === 'SYSTEM_ADMIN'
  const createNewGroup = useGroupStore((s) => s.createNewGroup)

  const [values, setValues] = useState<GroupFormValues>(EMPTY_VALUES)
  const [stewards, setStewards] = useState<UserSummary[]>(() =>
    user ? [{ id: user.id, displayName: user.displayName, email: user.email }] : [],
  )
  const [error, setError] = useState<string | null>(null)
  const [nameMissing, setNameMissing] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  function handleClose() {
    if (!submitting) onClose()
  }

  async function handleCreate() {
    const name = values.name.trim()
    if (!name) {
      setNameMissing(true)
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      await createNewGroup(name, values.description.trim(), {
        releasedForUse: values.released,
        protectedGroup: values.protectedGroup,
        stewardIds: stewards.map((steward) => steward.id),
      })
      onCreated()
    } catch (err) {
      setError(errorMessage(err, 'Gruppe konnte nicht angelegt werden'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <FormDialog
      titleId="group-create-title"
      title="Gruppe anlegen"
      submitLabel="Anlegen"
      onSubmit={() => void handleCreate()}
      onClose={handleClose}
      busy={submitting}
      busyAnnouncement="Die Gruppe wird angelegt"
    >
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      <GroupFormFields
        values={values}
        onChange={(next) => {
          setValues(next)
          setNameMissing(false)
        }}
        nameError={nameMissing ? NAME_MISSING : undefined}
        idPrefix="group-create"
        canProtect={isSystemAdmin}
        autoFocusName
      />
      <Divider sx={{ my: 2 }} />
      <InitialStewardsSection
        stewards={stewards}
        onChange={setStewards}
        currentUserId={user?.id}
        canRemoveSelf={isSystemAdmin}
      />
    </FormDialog>
  )
}
