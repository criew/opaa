import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import visuallyHidden from '@mui/utils/visuallyHidden'
import { fontSize } from '@/shared/theme/tokens'
import { CHAT_MAX_WIDTH } from '@/shared/theme/theme'
import { AiNotice } from './AiNotice'
import { lengthAnnouncement } from './chatInputText'

interface ChatInputFooterProps {
  /** The input's hint; rendered hidden under `hintId`, which the field names as description. */
  hint: string
  hintId: string
  scopeNotice: string | null
  showAiNotice: boolean
  dictationError: string | null
  /** The visible counter under `lengthCounterId`, also named as the field's description. */
  lengthCounter: string | null
  lengthCounterId: string
  questionTooLong: boolean
  questionLength: number
}

/** The quiet, neutral line under the chat input. */
export default function ChatInputFooter({
  hint,
  hintId,
  scopeNotice,
  showAiNotice,
  dictationError,
  lengthCounter,
  lengthCounterId,
  questionTooLong,
  questionLength,
}: ChatInputFooterProps) {
  return (
    <Box sx={{ maxWidth: CHAT_MAX_WIDTH, mx: 'auto', mt: 0.875 }}>
      {/* The placeholder vanishes while typing; the description keeps the hint reachable. */}
      {hint && (
        <Box component="span" id={hintId} sx={visuallyHidden}>
          {hint}
        </Box>
      )}
      {scopeNotice && (
        <Typography component="div" sx={{ fontSize: fontSize.meta, color: 'text.secondary' }}>
          {scopeNotice}
        </Typography>
      )}
      {showAiNotice && <AiNotice variant="line" />}
      {dictationError && (
        <Typography
          component="div"
          role="alert"
          sx={{ fontSize: fontSize.meta, color: 'error.main' }}
        >
          {dictationError}
        </Typography>
      )}
      {lengthCounter && (
        <Typography
          id={lengthCounterId}
          component="div"
          sx={{
            fontSize: fontSize.meta,
            color: questionTooLong ? 'error.main' : 'text.secondary',
          }}
        >
          {lengthCounter}
        </Typography>
      )}
      <Box component="div" aria-live="polite" sx={visuallyHidden}>
        {lengthAnnouncement(questionLength)}
      </Box>
    </Box>
  )
}
