import Typography from '@mui/material/Typography'
import { outlinedBadgeSx } from './badgeStyles'

interface MetaBadgeProps {
  children: string
  /** Breaks onto a second line where the column is narrower than the label (table cells). */
  wrap?: boolean
  /** A fuller name for assistive technology where the short word needs its context. */
  ariaLabel?: string
}

/**
 * The quiet text label of guidelines 5.5: `border-strong` outline, `fg-2` text, never a signal
 * colour. Too wide for its column, it ends in „…“ with the word in a tooltip (guidelines 5.3).
 */
export default function MetaBadge({ children, wrap = false, ariaLabel }: MetaBadgeProps) {
  return (
    <Typography
      component="span"
      {...(ariaLabel && { role: 'img', 'aria-label': ariaLabel })}
      title={wrap ? undefined : children}
      sx={{
        ...outlinedBadgeSx,
        px: 1,
        py: 0.25,
        display: 'inline-block',
        maxWidth: '100%',
        verticalAlign: 'middle',
        ...(wrap ? { whiteSpace: 'normal' } : { overflow: 'hidden', textOverflow: 'ellipsis' }),
      }}
    >
      {children}
    </Typography>
  )
}
