import type { ReactNode } from 'react'
import { Link as RouterLink } from 'react-router'
import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import type { RowTarget } from './rowTarget'

/**
 * The row's one tab stop: its title, as a link to the route or a button for the panel. It is
 * named by the entry alone, not by the badges and second lines of the title cell.
 */
export function RowLink({
  target,
  label,
  children,
}: {
  target: RowTarget
  label: string
  children: ReactNode
}) {
  const sx = { display: 'block', minWidth: 0, color: 'inherit', borderRadius: 0.5 } as const
  if ('to' in target) {
    return (
      <Link
        component={RouterLink}
        to={target.to}
        underline="none"
        aria-label={label}
        data-row-link=""
        sx={sx}
      >
        {children}
      </Link>
    )
  }
  if (target.href !== undefined) {
    return (
      <Link
        href={target.href}
        underline="none"
        aria-label={label}
        data-row-link=""
        onClick={(event) => {
          // A modified click opens the address in a new tab or window, as on any link.
          if (event.metaKey || event.ctrlKey || event.shiftKey) return
          event.preventDefault()
          target.onOpen()
        }}
        sx={sx}
      >
        {children}
      </Link>
    )
  }
  return (
    <Box
      role="button"
      tabIndex={0}
      aria-label={label}
      data-row-link=""
      aria-expanded={target.expanded}
      onClick={target.onOpen}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        target.onOpen()
      }}
      sx={{ ...sx, cursor: 'pointer' }}
    >
      {children}
    </Box>
  )
}
