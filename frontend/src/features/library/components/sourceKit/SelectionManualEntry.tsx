import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { fontFamily, fontSize } from '@/shared/theme/tokens'
import { TextAction } from '@/shared/ui/DetailSection'
import type { ManualEntry } from './selection'

interface SelectionManualEntryProps {
  manual: ManualEntry
  open: boolean
  onOpen: () => void
  text: string
  onText: (text: string) => void
  error: string | null
  onAdd: () => void
}

/** „Von Hand eintragen …“: an object the listing does not offer, typed by its name or address. */
export default function SelectionManualEntry({
  manual,
  open,
  onOpen,
  text,
  onText,
  error,
  onAdd,
}: SelectionManualEntryProps) {
  return (
    <Box sx={{ mt: 2 }}>
      {!open ? (
        <TextAction onClick={onOpen}>Von Hand eintragen …</TextAction>
      ) : (
        <Box>
          <Typography
            component="label"
            htmlFor="selection-manual"
            sx={{
              display: 'block',
              fontSize: fontSize.meta,
              color: 'text.secondary',
              mb: '5px',
            }}
          >
            {manual.label}
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <TextField
              id="selection-manual"
              size="small"
              value={text}
              placeholder={manual.placeholder}
              onChange={(e) => onText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  onAdd()
                }
              }}
              error={error !== null}
              helperText={error}
              sx={{ flex: '1 1 220px' }}
              slotProps={{ htmlInput: { sx: { fontFamily: fontFamily.mono } } }}
            />
            <Button variant="outlined" onClick={onAdd}>
              {manual.kind === 'open' ? 'Öffnen' : 'Hinzufügen'}
            </Button>
          </Box>
        </Box>
      )}
    </Box>
  )
}
