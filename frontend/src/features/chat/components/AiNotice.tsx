import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import SmartToyOutlinedIcon from '@mui/icons-material/SmartToyOutlined'
import { useBrandingStore } from '@/shared/branding/brandingStore'
import {
  darkRoles,
  fontSize,
  iconSize,
  lightRoles,
  radius,
  readingWidth,
} from '@/shared/theme/tokens'
import { tourAnchor } from '@/shared/ui/a11y/tourAnchor'

/** The accessible name of the notice region; screen readers announce it before the text. */
const NOTICE_NAME = 'Hinweis zur KI-Nutzung'

/**
 * The AI notice (Art. 50 AI Act) in the branding's wording; the store always holds a text, so it
 * cannot be off. `prominent` is the empty chat's notice, a filled info box, `line` the quiet line
 * under the input from the first question on.
 */
export function AiNotice({ variant }: { variant: 'prominent' | 'line' }) {
  const notice = useBrandingStore((s) => s.branding.aiNotice)

  if (variant === 'line') {
    return (
      <Typography
        component="div"
        role="note"
        aria-label={NOTICE_NAME}
        data-testid="ai-notice-line"
        {...tourAnchor('ai-notice')}
        // the full text stays in the DOM (screen readers, title); the line itself shows two rows
        title={notice}
        sx={{
          fontSize: fontSize.meta,
          color: 'text.secondary',
          display: '-webkit-box',
          WebkitBoxOrient: 'vertical',
          WebkitLineClamp: 2,
          overflow: 'hidden',
        }}
      >
        {notice}
      </Typography>
    )
  }

  return (
    <Box
      role="note"
      aria-label={NOTICE_NAME}
      data-testid="ai-notice"
      {...tourAnchor('ai-notice')}
      sx={(theme) => ({
        display: 'flex',
        alignItems: 'flex-start',
        gap: 1,
        maxWidth: readingWidth,
        mx: 2,
        px: 2,
        py: 1.5,
        // bg-3, the muted surface: a filled box without a side stroke (guidelines 2.2).
        bgcolor: (theme.palette.mode === 'dark' ? darkRoles : lightRoles).bg3,
        borderRadius: `${radius.md}px`,
        color: 'text.primary',
        textAlign: 'left',
      })}
    >
      <InfoOutlinedIcon
        aria-hidden
        sx={{ fontSize: iconSize.md, mt: '1px', flex: 'none', color: 'text.secondary' }}
      />
      <Typography variant="body2">{notice}</Typography>
    </Box>
  )
}

/** The mark at the foot of every answer; set by the role alone, so older chats carry it too. */
export function AiAnswerMark() {
  return (
    <Typography
      component="span"
      role="note"
      aria-label="Diese Antwort wurde von einer KI erzeugt"
      data-testid="ai-answer-mark"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.5,
        fontSize: fontSize.meta,
        fontWeight: 500,
        color: 'text.secondary',
        whiteSpace: 'nowrap',
      }}
    >
      <SmartToyOutlinedIcon aria-hidden sx={{ fontSize: iconSize.xs }} />
      KI-erzeugt
    </Typography>
  )
}
