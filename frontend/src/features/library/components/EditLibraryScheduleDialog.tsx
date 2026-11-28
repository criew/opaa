import { useState } from 'react'
import Alert from '@mui/material/Alert'
import Stack from '@mui/material/Stack'
import type { LibrarySchedule } from '@/shared/api/types'
import { useLibraryStore } from '../stores/libraryStore'
import LibraryScheduleForm from './schedule/LibraryScheduleForm'
import {
  scheduleUpdateFrom,
  scheduleValuesFrom,
  validateScheduleValues,
} from '../utils/librarySchedule'
import FormDialog from '@/shared/ui/dialog/FormDialog'
import { errorMessage } from '@/shared/utils/errorMessage'

interface EditLibraryScheduleDialogProps {
  open: boolean
  onClose: () => void
  libraryId: string
  schedule: LibrarySchedule | null | undefined
  // The backend overwrites name/description whenever present, so they are resent unchanged.
  library: {
    name: string
    description?: string | null
  }
}

/**
 * The Bearbeiten-Weg of the Zeitplan; the fields live in {@link LibraryScheduleForm}, shared with
 * the Anlage-Assistent, and this dialog adds the save.
 */
export default function EditLibraryScheduleDialog({
  open,
  onClose,
  libraryId,
  schedule,
  library,
}: EditLibraryScheduleDialogProps) {
  const updateExistingLibrary = useLibraryStore((s) => s.updateExistingLibrary)

  const [values, setValues] = useState(() => scheduleValuesFrom(schedule))
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function handleClose() {
    if (submitting) return
    onClose()
  }

  async function handleSave() {
    const validationError = validateScheduleValues(values)
    if (validationError) {
      setError(validationError)
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      await updateExistingLibrary(libraryId, {
        name: library.name,
        description: library.description ?? undefined,
        // No source configuration field: the backend then keeps the stored configuration.
        ...scheduleUpdateFrom(values),
      })
      onClose()
    } catch (err) {
      setError(errorMessage(err, 'Zeitplan konnte nicht gespeichert werden'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <FormDialog
      open={open}
      title="Zeitplan bearbeiten"
      submitLabel="Speichern"
      onSubmit={() => void handleSave()}
      onClose={handleClose}
      busy={submitting}
      busyAnnouncement="Der Zeitplan wird gespeichert"
    >
      <Stack spacing={2} sx={{ mt: 1 }}>
        {error && <Alert severity="error">{error}</Alert>}
        <LibraryScheduleForm
          idPrefix="library-schedule"
          values={values}
          onChange={(patch) => setValues((prev) => ({ ...prev, ...patch }))}
        />
      </Stack>
    </FormDialog>
  )
}
