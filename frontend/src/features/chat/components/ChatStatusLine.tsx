import Box from '@mui/material/Box'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'

interface ChatStatusLineProps {
  /** A short sentence on what the answer is doing right now ("Denkt nach …"). */
  text: string
}

/**
 * The running answer's status line: the only spinner with visible text (guidelines 5.7). One
 * mounted line throughout, so a screen reader announces each text change; its size stays fixed
 * so nothing below moves.
 */
export default function ChatStatusLine({ text }: ChatStatusLineProps) {
  return (
    <Box
      role="status"
      aria-live="polite"
      data-testid="chat-status-line"
      sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2, mb: 1 }}
    >
      <CircularProgress size={16} aria-hidden />
      <Typography variant="body2" noWrap sx={{ color: 'text.secondary', minWidth: 0 }}>
        {text}
      </Typography>
    </Box>
  )
}
