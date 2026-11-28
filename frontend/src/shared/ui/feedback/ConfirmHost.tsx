import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined'
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined'
import type { ConfirmTone } from '../../stores/confirmStore'
import { useConfirmStore } from '../../stores/confirmStore'
import { fontSize, iconSize } from '../../theme/tokens'

const TONE_COLOR: Record<ConfirmTone, string> = {
  danger: 'error.main',
  caution: 'warning.main',
  neutral: 'divider',
}

const TONE_ICON: Record<ConfirmTone, typeof ErrorOutlineOutlinedIcon | null> = {
  danger: ErrorOutlineOutlinedIcon,
  caution: WarningAmberOutlinedIcon,
  neutral: null,
}

/**
 * The confirmation overlay replacing `window.confirm`, fed from {@link ../../stores/confirmStore}:
 * question as title, consequence as content, verb on the button, „Abbrechen“ focused for an
 * irreversible action; signal colour only in edge and icon (guidelines 2.3).
 */
export default function ConfirmHost() {
  const request = useConfirmStore((s) => s.request)
  const settle = useConfirmStore((s) => s.settle)
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  const tone = request?.tone ?? 'neutral'
  const Icon = TONE_ICON[tone]

  return (
    <Dialog
      // One key per request: the dialog opens anew for a second question instead of swapping its
      // text into the standing one - and focus is set anew along the way.
      key={request?.id ?? 'none'}
      open={request !== null}
      onClose={() => settle(false)}
      maxWidth="xs"
      fullWidth
      transitionDuration={reducedMotion ? 0 : 160}
      aria-labelledby="confirm-question"
      aria-describedby={request?.consequence ? 'confirm-consequence' : undefined}
      slotProps={{
        paper: {
          sx: {
            borderLeft: 3,
            borderLeftColor: TONE_COLOR[tone],
          },
        },
      }}
    >
      <DialogTitle
        id="confirm-question"
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: 1.25,
          fontSize: fontSize.title,
          pb: 1,
        }}
      >
        {Icon && (
          <Icon
            aria-hidden
            sx={{ fontSize: iconSize.md, color: TONE_COLOR[tone], flex: 'none', mt: '2px' }}
          />
        )}
        <Box component="span">{request?.question}</Box>
      </DialogTitle>
      {request?.consequence && (
        <DialogContent sx={{ pt: 0 }}>
          <Typography
            id="confirm-consequence"
            // `pre-line`: a consequence of two sentences of different weight sets them apart
            // with a blank line. Automatic wrapping is not affected.
            sx={{
              fontSize: fontSize.text,
              color: 'text.secondary',
              maxWidth: '60ch',
              whiteSpace: 'pre-line',
            }}
          >
            {request.consequence}
          </Typography>
        </DialogContent>
      )}
      <DialogActions sx={{ px: 3, pb: 2.5, pt: 2 }}>
        {/* Fixed identifiers: the label changes per action, but the E2E suite needs
           a handle that is the same for every confirmation. */}
        <Button
          id="confirm-cancel"
          onClick={() => settle(false)}
          // For an irreversible action the initial focus is on cancel, so a reflexive Enter
          // destroys nothing.
          autoFocus={tone === 'danger'}
        >
          {request?.cancelLabel ?? 'Abbrechen'}
        </Button>
        <Button
          id="confirm-accept"
          variant="contained"
          color={tone === 'danger' ? 'error' : 'primary'}
          onClick={() => settle(true)}
          // eslint-disable-next-line jsx-a11y-x/no-autofocus
          autoFocus={tone !== 'danger'}
        >
          {request?.confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
