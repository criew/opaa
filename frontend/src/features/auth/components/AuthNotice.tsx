import type { ReactNode } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import PageHeading from '@/shared/ui/a11y/PageHeading'
import { fontSize } from '@/shared/theme/tokens'

interface AuthNoticeProps {
  /** The page's one h1 - it stays the same whether the outcome was success or failure. */
  heading: string
  severity: 'success' | 'error' | 'warning' | 'info'
  message: string
  /** Further sentence below the alert, e.g. what happens next. */
  detail?: string
  /** The way on from here - always exactly one, never a dead end. */
  children?: ReactNode
}

/**
 * The outcome of a self-service step as a view in place of the form, with one way on, rather than
 * a popup that would vanish from an otherwise empty screen. MUI's Alert carries `role="alert"`, so
 * the sentence is announced.
 */
export default function AuthNotice({
  heading,
  severity,
  message,
  detail,
  children,
}: AuthNoticeProps) {
  return (
    <>
      <PageHeading title={heading} variant="h5" />
      <Alert severity={severity} sx={{ mt: 2, textAlign: 'left' }}>
        {message}
      </Alert>
      {detail && (
        <Typography sx={{ mt: 2, fontSize: fontSize.text, color: 'text.secondary' }}>
          {detail}
        </Typography>
      )}
      {children && <Box sx={{ mt: 3, fontSize: fontSize.text }}>{children}</Box>}
    </>
  )
}
