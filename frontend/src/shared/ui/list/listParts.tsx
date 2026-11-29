import type { ReactNode } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import { fontFamily, fontSize, iconSize } from '../../theme/tokens'
import { ellipsisSx } from './adminListStyles'

/**
 * A reason behind an info symbol, so a state stays one word on one line. The symbol is focusable
 * and carries the reason as its name: the tooltip opens on hover and on keyboard focus, and a
 * screen reader announces the reason without it.
 */
export function InfoHint({ label, reason }: { label: string; reason: string }) {
  return (
    <Tooltip title={reason}>
      <Box
        component="span"
        role="img"
        tabIndex={0}
        aria-label={`${label}: ${reason}`}
        sx={{
          display: 'inline-flex',
          color: 'text.secondary',
          borderRadius: '50%',
          cursor: 'help',
        }}
      >
        <InfoOutlinedIcon aria-hidden sx={{ fontSize: iconSize.sm }} />
      </Box>
    </Tooltip>
  )
}

/**
 * A state as a coloured dot next to its word - meaning-only colour, never a coloured chip
 * (guidelines 1.2, 5.5) - with an optional reason behind an info symbol.
 */
export function StateLabel({
  color,
  label,
  hint,
}: {
  color: string
  label: string
  hint?: { label: string; reason: string } | null
}): ReactNode {
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
      <Box
        component="span"
        aria-hidden="true"
        sx={{ width: 8, height: 8, borderRadius: '50%', flex: 'none', bgcolor: color }}
      />
      <Typography component="span" sx={{ fontSize: fontSize.text, fontWeight: 500 }}>
        {label}
      </Typography>
      {hint && <InfoHint label={hint.label} reason={hint.reason} />}
    </Stack>
  )
}

/**
 * A text of a cell on one line: cut off with an ellipsis, the full value in the tooltip
 * (guidelines 5.3, checklist P22). `strong` for the name that carries the row, `secondary` for
 * the line below it, `mono` for an identifier.
 */
export function ListText({
  children,
  strong = false,
  secondary = false,
  mono = false,
}: {
  children: string | number | null | undefined
  strong?: boolean
  secondary?: boolean
  mono?: boolean
}) {
  if (children === null || children === undefined || children === '') return null
  return (
    <Typography
      title={String(children)}
      sx={{
        ...ellipsisSx,
        display: 'block',
        minWidth: 0,
        fontSize: secondary || mono ? fontSize.meta : fontSize.text,
        ...(strong && { fontWeight: 600 }),
        ...(secondary && { color: 'text.secondary' }),
        ...(mono && { fontFamily: fontFamily.mono }),
      }}
    >
      {children}
    </Typography>
  )
}

/**
 * The one visible action of a row (guidelines 5.3): compact, secondary, a verb. Never primary,
 * never danger text; everything further and everything destructive goes behind „⋯".
 */
export function RowAction({
  children,
  label,
  onClick,
  disabled = false,
  loading = false,
}: {
  /** The verb. */
  children: string
  /** The accessible name where the verb alone does not tell rows apart. */
  label?: string
  onClick: () => void
  disabled?: boolean
  loading?: boolean
}) {
  return (
    <Button
      size="small"
      variant="outlined"
      aria-label={label}
      disabled={disabled}
      loading={loading}
      onClick={onClick}
      sx={{ whiteSpace: 'nowrap' }}
    >
      {children}
    </Button>
  )
}

/**
 * A row that asks for an answer out of two (guidelines 5.3, „Entscheidungszeile"): both answers
 * stand visible as compact secondary buttons, the accepting one first. The only exception to
 * „at most one visible action per row"; nothing else goes into such a row.
 */
export function RowDecision({
  accept,
  decline,
  disabled = false,
}: {
  accept: { verb: string; label: string; onClick: () => void }
  decline: { verb: string; label: string; onClick: () => void }
  disabled?: boolean
}) {
  return (
    <Box sx={{ display: 'inline-flex', gap: 1 }}>
      <RowAction label={accept.label} disabled={disabled} onClick={accept.onClick}>
        {accept.verb}
      </RowAction>
      <RowAction label={decline.label} disabled={disabled} onClick={decline.onClick}>
        {decline.verb}
      </RowAction>
    </Box>
  )
}
