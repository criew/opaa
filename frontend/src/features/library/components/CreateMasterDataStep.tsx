import type { Ref } from 'react'
import Typography from '@mui/material/Typography'
import { AssetNameFields } from '@/features/asset'

interface CreateMasterDataStepProps {
  /** An upload library is filled on its detail page; the step says so. */
  uploadLibrary: boolean
  name: string
  onNameChange: (name: string) => void
  nameError: string | null
  nameInputRef: Ref<HTMLInputElement>
  description: string
  onDescriptionChange: (description: string) => void
}

/** The step „Stammdaten“ of the library wizard: name and description. */
export default function CreateMasterDataStep({
  uploadLibrary,
  name,
  onNameChange,
  nameError,
  nameInputRef,
  description,
  onDescriptionChange,
}: CreateMasterDataStepProps) {
  return (
    <>
      {uploadLibrary && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          Dokumente laden Sie nach dem Anlegen auf der Detailseite hoch — einzeln oder gebündelt.
        </Typography>
      )}
      <AssetNameFields
        idPrefix="library-create"
        name={name}
        onNameChange={onNameChange}
        nameError={nameError}
        nameInputRef={nameInputRef}
        description={description}
        onDescriptionChange={onDescriptionChange}
        namePlaceholder="z. B. Rechtsquellen Soziales"
      />
    </>
  )
}
