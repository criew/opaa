import Box from '@mui/material/Box'
import Stack from '@mui/material/Stack'
import TableCell from '@mui/material/TableCell'
import TableSortLabel from '@mui/material/TableSortLabel'
import visuallyHidden from '@mui/utils/visuallyHidden'

export type SortDirection = 'asc' | 'desc'

/** The sort state of a list and how a click on a column head changes it. */
export interface SortBinding<F extends string> {
  sort: F
  direction: SortDirection
  onSort: (sort: F, direction: SortDirection) => void
  /** The column head's own word. */
  labels: Record<F, string>
  /** What the screen reader announces after a click - for ranked columns the order itself. */
  descriptions: Record<F, string>
}

function SortableLabel<F extends string>({
  field,
  binding,
}: {
  field: F
  binding: SortBinding<F>
}) {
  const active = binding.sort === field
  return (
    <TableSortLabel
      active={active}
      direction={active ? binding.direction : 'asc'}
      onClick={() => binding.onSort(field, active && binding.direction === 'asc' ? 'desc' : 'asc')}
    >
      {binding.labels[field]}
      {active && (
        <span style={visuallyHidden}>
          {binding.direction === 'asc'
            ? `aufsteigend nach ${binding.descriptions[field]} sortiert`
            : `absteigend nach ${binding.descriptions[field]} sortiert`}
        </span>
      )}
    </TableSortLabel>
  )
}

/** A header cell with one or several sort controls - several where a column carries two values. */
export function SortableHeadCell<F extends string>({
  fields,
  binding,
  width,
  align,
}: {
  fields: F[]
  binding: SortBinding<F>
  width?: string | number
  align?: 'left' | 'right'
}) {
  const active = fields.includes(binding.sort)
  return (
    <TableCell
      align={align}
      sortDirection={active ? binding.direction : false}
      sx={width !== undefined ? { width } : undefined}
    >
      <Stack
        direction="row"
        spacing={0.5}
        sx={{ alignItems: 'center', justifyContent: align === 'right' ? 'flex-end' : undefined }}
      >
        {fields.map((field, index) => (
          <Box key={field} component="span" sx={{ display: 'inline-flex', alignItems: 'center' }}>
            {index > 0 && (
              <Box component="span" aria-hidden="true" sx={{ mr: 0.5, color: 'text.disabled' }}>
                ·
              </Box>
            )}
            <SortableLabel field={field} binding={binding} />
          </Box>
        ))}
      </Stack>
    </TableCell>
  )
}
