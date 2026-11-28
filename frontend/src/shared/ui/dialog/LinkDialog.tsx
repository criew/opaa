import type { ReactNode } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { fontFamily, fontSize, radius } from '../../theme/tokens'
import { copyOnce } from '../../utils/copyOnce'
import SecretDialog from './SecretDialog'

/**
 * The one-time display of a link a person redeems herself (setup, reset, handover): recipient,
 * how to hand it over, the link itself and what to do once it is lost. A path relative to the
 * installation is called out, since it is not usable as it stands.
 */
export default function LinkDialog({
  titleId,
  title,
  email,
  warning,
  url,
  valueTestId,
  lostHint,
  onClose,
}: {
  titleId: string
  title: string
  /** The recipient's address, left out where there is none. */
  email?: string | null
  /** How the link has to be handed over; left out where nothing needs saying. */
  warning?: ReactNode
  url: string
  valueTestId: string
  /** What to do if the link gets lost - it is shown only now. */
  lostHint: ReactNode
  onClose: () => void
}) {
  return (
    <SecretDialog
      titleId={titleId}
      title={title}
      onCopy={() => void copyOnce(url, 'Der Link')}
      onClose={onClose}
    >
      {email && (
        <Typography sx={{ fontSize: fontSize.text, color: 'text.secondary', mb: 1.5 }}>
          {email}
        </Typography>
      )}
      {warning && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {warning}
        </Alert>
      )}
      <Box
        data-testid={valueTestId}
        sx={{
          fontFamily: fontFamily.mono,
          fontSize: fontSize.meta,
          p: 1.25,
          border: 1,
          borderColor: 'divider',
          borderRadius: `${radius.sm}px`,
          overflowWrap: 'anywhere',
        }}
      >
        {url}
      </Box>
      {url.startsWith('/') && (
        <Typography sx={{ fontSize: fontSize.meta, color: 'text.secondary', mt: 1 }}>
          Dies ist ein Pfad relativ zur Installation, weil keine öffentliche Basis-URL gesetzt ist –
          setzen Sie die Adresse Ihrer Installation davor.
        </Typography>
      )}
      <Alert severity="info" sx={{ mt: 2 }}>
        {lostHint}
      </Alert>
    </SecretDialog>
  )
}
