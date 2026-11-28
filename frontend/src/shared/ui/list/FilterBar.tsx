import { useEffect, useEffectEvent, useState } from 'react'
import type { ReactNode } from 'react'
import Box from '@mui/material/Box'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import type { SxProps, Theme } from '@mui/material/styles'
import FormField from '../form/FormField'

/** How long a keystroke waits before it becomes a request (300 ms entprellt). */
export const SEARCH_DEBOUNCE_MS = 300

const selectSx = { minWidth: 150, flex: '0 1 180px' } as const

/** The row of search and filters above an administration list; it carries filters only. */
export function FilterBar({ children }: { children: ReactNode }) {
  return (
    <Stack
      direction="row"
      spacing={1.5}
      sx={{ flexWrap: 'wrap', rowGap: 1.5, alignItems: 'flex-end', mb: 2 }}
    >
      {children}
    </Stack>
  )
}

/**
 * The debounced search field of a filter bar. Typing stays local and follows `query` as soon as it
 * is set from elsewhere: derived while rendering instead of synchronized in an effect, `basedOn`
 * records against which `query` was typed, so a value set from outside wins at once.
 */
export function FilterSearch({
  query,
  onCommit,
  placeholder,
  label,
}: {
  query: string
  /** Receives the typed text once it has rested for SEARCH_DEBOUNCE_MS. */
  onCommit: (query: string) => void
  placeholder: string
  /** The accessible name, e.g. „Konten suchen“. */
  label: string
}) {
  const [typed, setTyped] = useState<{ value: string; basedOn: string } | null>(null)
  const search = typed && typed.basedOn === query ? typed.value : query
  const commit = useEffectEvent((value: string) => onCommit(value))

  // A request per keystroke would make the table flicker and would hit the rate limit of the
  // admin API for nothing. The timer is cleared on every change, so only the last one fires.
  useEffect(() => {
    if (search === query) return
    // Once committed the caller holds the query; dropping the typed copy keeps a later reset of
    // the filters from bringing the old text back.
    const timer = setTimeout(() => {
      setTyped(null)
      commit(search)
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [search, query])

  return (
    <Box sx={{ flex: '1 1 220px', minWidth: 180 }}>
      <TextField
        size="small"
        fullWidth
        value={search}
        onChange={(e) => setTyped({ value: e.target.value, basedOn: query })}
        placeholder={placeholder}
        type="search"
        slotProps={{ htmlInput: { 'aria-label': label, 'data-list-search': '' } }}
      />
    </Box>
  )
}

/** A select of a filter bar; `label` names it for assistive technology only. */
export function FilterSelect({
  label,
  value,
  onChange,
  sx = selectSx,
  children,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  sx?: SxProps<Theme>
  /** The `MenuItem`s. */
  children: ReactNode
}) {
  return (
    <FormField
      size="small"
      select
      sx={sx}
      label={label}
      hideLabel
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {children}
    </FormField>
  )
}
