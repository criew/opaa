import { useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import {
  SubjectFormRow,
  USER_CHOICE_MISSING,
  UserPicker,
  useRequiredChoice,
} from '@/features/principal'
import type { UserSummary } from '@/shared/api/types'

/**
 * Picks a person to appoint as steward. Without a choice the picker says so; the choice is
 * cleared once `onAppoint` reports success.
 */
export default function StewardAppointRow({
  excludedUserIds,
  onAppoint,
}: {
  /** The current stewards, who cannot be picked again. */
  excludedUserIds: string[]
  onAppoint: (user: UserSummary) => boolean | Promise<boolean>
}) {
  const [selected, setSelected] = useState<UserSummary | null>(null)
  const choice = useRequiredChoice(USER_CHOICE_MISSING)

  async function appoint() {
    if (!choice.check(Boolean(selected)) || !selected) return
    if (await onAppoint(selected)) setSelected(null)
  }

  return (
    <Box sx={{ pt: 1 }}>
      <SubjectFormRow
        picker={
          <UserPicker
            ariaLabel="Verantwortliche Person"
            placeholder="Person suchen …"
            value={selected}
            onChange={(next) => {
              choice.clear()
              setSelected(next)
            }}
            errorText={choice.errorText}
            inputRef={choice.inputRef}
            grow
            excludedUserIds={excludedUserIds}
          />
        }
        action={
          <Button variant="outlined" onClick={() => void appoint()}>
            Als verantwortlich benennen
          </Button>
        }
      />
    </Box>
  )
}
