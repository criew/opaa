import Stack, { type StackProps } from '@mui/material/Stack'
import { LABELLED_FIELD_CLASS } from './FormField'
import { FORM_FIELD_LABEL_BLOCK_PX } from './FormFieldLabel'

/**
 * Fields in one line, or a field with its button. Tops align; unlabeled controls move down by a
 * label's height. A column below `sm`.
 */
export default function FormFieldRow({ sx, ...rest }: StackProps) {
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      spacing={2}
      {...rest}
      sx={[
        (theme) => ({
          [theme.breakpoints.up('sm')]: {
            alignItems: 'flex-start',
            [`& > :not(.${LABELLED_FIELD_CLASS})`]: { mt: `${FORM_FIELD_LABEL_BLOCK_PX}px` },
          },
        }),
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    />
  )
}
