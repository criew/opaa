import type { FormEvent, ReactNode, RefObject } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import AuthLayout from './AuthLayout'
import SignInLink from './SignInLink'
import SectionHead from '@/shared/ui/SectionHead'
import PageHeading from '@/shared/ui/a11y/PageHeading'
import { fontSize, radius } from '@/shared/theme/tokens'

interface AuthFormProps {
  heading: string
  /** Shown between the heading and the error message, e.g. why the form is required. */
  notice?: ReactNode
  formError: string | null
  /** Takes the focus when a refusal names no field (see useErrorFocus). */
  alertRef: RefObject<HTMLDivElement | null>
  /** Id of the section head that names the form. */
  titleId: string
  title: string
  intro: ReactNode
  onSubmit: (event: FormEvent) => void
  busy: boolean
  /** The button's label, the in-flight wording while `busy`. */
  submitLabel: string
  /** The fields, above the submit button; the caller disables them while `busy`. */
  children: ReactNode
  /** What follows the form; the way back to the sign-in unless given. */
  footer?: ReactNode
}

/**
 * The form view shared by the pages before the session: heading, the refusal of the last attempt,
 * a named form with its fields and submit button, and one way on below it.
 */
export default function AuthForm({
  heading,
  notice,
  formError,
  alertRef,
  titleId,
  title,
  intro,
  onSubmit,
  busy,
  submitLabel,
  children,
  footer = <SignInLink sx={{ mt: 3 }} />,
}: AuthFormProps) {
  return (
    <AuthLayout>
      <PageHeading title={heading} variant="h5" />
      {notice}
      {formError && (
        <Alert ref={alertRef} tabIndex={-1} severity="error" sx={{ mt: 2, textAlign: 'left' }}>
          {formError}
        </Alert>
      )}
      <Box component="form" aria-labelledby={titleId} onSubmit={onSubmit} noValidate sx={{ mt: 3 }}>
        <SectionHead id={titleId} underline={false}>
          {title}
        </SectionHead>
        <Typography sx={{ fontSize: fontSize.text, color: 'text.secondary', mt: 0.5, mb: 2 }}>
          {intro}
        </Typography>
        <Stack spacing={2}>
          {children}
          <Button
            type="submit"
            variant="contained"
            disabled={busy}
            sx={{ alignSelf: 'flex-start', borderRadius: `${radius.md}px`, minWidth: 140 }}
          >
            {submitLabel}
          </Button>
        </Stack>
      </Box>
      {footer}
    </AuthLayout>
  )
}
