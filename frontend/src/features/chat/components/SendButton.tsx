import IconButton from '@mui/material/IconButton'
import SendIcon from '@mui/icons-material/Send'
import { iconSize } from '@/shared/theme/tokens'

interface SendButtonProps {
  onClick: () => void
  disabled: boolean
}

/** A send symbol, not "Fragen" - the input triggers more than questions. */
export default function SendButton({ onClick, disabled }: SendButtonProps) {
  return (
    <IconButton
      color="primary"
      onClick={onClick}
      disabled={disabled}
      aria-label="Senden"
      sx={{
        alignSelf: 'flex-end',
        bgcolor: 'actionSurface.main',
        color: 'actionSurface.contrastText',
        borderRadius: '8px',
        p: 1,
        '&:hover': { bgcolor: 'actionSurface.hover' },
        '&:active': { bgcolor: 'actionSurface.press' },
        '&.Mui-disabled': { bgcolor: 'action.disabledBackground', color: 'action.disabled' },
      }}
    >
      <SendIcon sx={{ fontSize: iconSize.md }} />
    </IconButton>
  )
}
