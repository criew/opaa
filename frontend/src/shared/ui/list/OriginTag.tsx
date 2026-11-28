import type { ComponentProps, ElementType } from 'react'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { fontSize, iconSize } from '../../theme/tokens'

type OriginTagProps = {
  icon: ElementType
  /** Of this installation: drawn in the primary colour and bolder than a provider's name. */
  own: boolean
  label: string
} & Omit<ComponentProps<'span'>, 'children'>

/**
 * The origin of an account or a group in a list cell: icon and word, truncated with an ellipsis.
 * The icon carries no meaning of its own - the word next to it does (guidelines 1.2). Further
 * props and the ref reach the outer span, so a Tooltip can wrap the tag.
 */
export default function OriginTag({ icon: Icon, own, label, ...rest }: OriginTagProps) {
  return (
    <Stack
      direction="row"
      spacing={0.5}
      component="span"
      {...rest}
      sx={{ alignItems: 'center', display: 'inline-flex', minWidth: 0, maxWidth: '100%' }}
    >
      <Icon
        aria-hidden="true"
        sx={{
          fontSize: iconSize.sm,
          flex: 'none',
          color: own ? 'primary.main' : 'text.secondary',
        }}
      />
      <Typography
        component="span"
        sx={{
          fontSize: fontSize.meta,
          fontWeight: own ? 600 : 500,
          color: own ? 'text.primary' : 'text.secondary',
          minWidth: 0,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </Typography>
    </Stack>
  )
}
