import { useState } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import type { LibraryFolderListItem } from '@/shared/api/types'
import FormField from '@/shared/ui/form/FormField'
import FormDialog from '@/shared/ui/dialog/FormDialog'
import { errorMessage } from '@/shared/utils/errorMessage'

interface FolderNameDialogProps {
  open: boolean
  /** The folder to rename; without one the dialog creates a folder under the one being browsed. */
  folder?: LibraryFolderListItem | null
  onClose: () => void
  onSubmit: (name: string) => Promise<void>
}

/**
 * Names a new folder or renames one; a rename starts with the current name. A failure - a 409
 * name conflict above all - shows in the dialog, where the name is still there to correct.
 */
export default function FolderNameDialog({
  open,
  folder = null,
  onClose,
  onSubmit,
}: FolderNameDialogProps) {
  const rename = folder !== null
  const [name, setName] = useState(folder?.name ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [nameMissing, setNameMissing] = useState(false)

  async function handleSubmit() {
    if (!name.trim()) {
      setNameMissing(true)
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onSubmit(name.trim())
      onClose()
    } catch (err) {
      setError(
        errorMessage(
          err,
          rename ? 'Ordner konnte nicht umbenannt werden' : 'Ordner konnte nicht angelegt werden',
        ),
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <FormDialog
      open={open}
      title={folder ? `„${folder.name}“ umbenennen` : 'Neuer Ordner'}
      submitLabel={rename ? 'Umbenennen' : 'Anlegen'}
      onSubmit={() => void handleSubmit()}
      onClose={onClose}
      busy={saving}
      busyAnnouncement={rename ? 'Der Ordner wird umbenannt' : 'Der Ordner wird angelegt'}
    >
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      <Box sx={{ pt: 0.5 }}>
        <FormField
          label="Ordnername"
          id={rename ? 'rename-folder-name' : 'new-folder-name'}
          fullWidth
          size="small"
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setNameMissing(false)
          }}
          error={nameMissing}
          helperText={nameMissing ? 'Bitte einen Namen angeben.' : undefined}
        />
      </Box>
    </FormDialog>
  )
}
