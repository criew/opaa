import { Fragment, type ReactNode } from 'react'
import Box from '@mui/material/Box'
import Stack from '@mui/material/Stack'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme, type Theme } from '@mui/material/styles'
import visuallyHidden from '@mui/utils/visuallyHidden'
import { fontSize } from '../../theme/tokens'
import { adminTableSx, definitionListSx, ellipsisSx, listCardSx } from './adminListStyles'
import { ListPager, type PagerState } from './ListPager'
import { RowLink } from './RowLink'
import { followRowLink, type RowTarget } from './rowTarget'
import { SortableHeadCell, type SortBinding } from './SortableHeadCell'

/**
 * The building block of every table (guidelines 5.3): table from `md`, card list below. States
 * come from `shared/ui/states`; no theme imports MUI's `Table` itself (ESLint).
 */

export { ListPager, type PagerState } from './ListPager'
export { InfoHint, ListText, RowAction, RowDecision, StateLabel } from './listParts'
export type { RowTarget } from './rowTarget'
export type { SortBinding, SortDirection } from './SortableHeadCell'

/** The tone of a row that needs attention. */
export type RowTone = 'success' | 'warning' | 'error'

export interface AdminListColumn<Row, F extends string = never> {
  id: string
  /** The column head, one or two words; in the card list the term of the value. */
  head: string
  /** What a short head stands for, read out after it and not shown. */
  headNote?: string
  /** The sort fields this head offers; needs `sort` on the list. */
  sortFields?: F[]
  width?: string | number
  align?: 'left' | 'right'
  cell: (row: Row, index: number) => ReactNode
  /** Prose - a message, a result - may wrap; names, dates and labels never do. */
  wrap?: boolean
  /**
   * The place in the card below the `md` breakpoint: `title` heads the card (default for the
   * first column), `line` stands below the title without a term, `fact` is a term with its
   * value (default), `hidden` stays in the table only.
   */
  card?: 'title' | 'line' | 'fact' | 'hidden'
  /**
   * For the title column of a row with a target: what stands below the name outside the row's
   * link, e.g. state badges. The link is named by the entry alone, so a state inside it would
   * not be announced.
   */
  below?: (row: Row, index: number) => ReactNode
}

/** A bare string or number is cut off on one line and names itself in the tooltip. */
function cellContent(value: ReactNode): ReactNode {
  if (typeof value === 'string' || typeof value === 'number') {
    return (
      <Box component="span" title={String(value)} sx={{ ...ellipsisSx, display: 'block' }}>
        {value}
      </Box>
    )
  }
  return value
}

export interface AdminListProps<Row, F extends string = never> {
  /** The accessible name of table and card list. */
  label: string
  rows: readonly Row[]
  rowKey: (row: Row) => string
  /** The name of one entry, for its card. */
  rowLabel: (row: Row) => string
  /** At most seven (guidelines 5.3); what goes beyond belongs into the row's detail. */
  columns: ReadonlyArray<AdminListColumn<Row, F>>
  sort?: SortBinding<F>
  /** Where the row leads: the whole row is then the link, with one tab stop on its title. */
  rowTarget?: (row: Row) => RowTarget | null
  /** The trailing cell: at most one `RowAction`, and the „⋯" menu; or one `RowDecision`. */
  rowActions?: (row: Row, index: number) => ReactNode
  /** Width of the trailing cell; 56 px carries a „⋯" alone. */
  actionsWidth?: number
  /** A leading cell without a head word, e.g. the selection box of a bulk action. */
  leading?: { head: string; width: number; cell: (row: Row) => ReactNode }
  isSelected?: (row: Row) => boolean
  /** Marks a row that needs attention with a bar in the tone of its state. */
  rowTone?: (row: Row) => RowTone | null
  /** Below this width the table scrolls sideways inside its region instead of squeezing. */
  minWidth?: number
  /**
   * What does not fit the seven columns: shown below the row across its width while it returns
   * something, e.g. while the row is expanded.
   */
  rowDetail?: (row: Row) => ReactNode
  /** Paging; shown only when there is more than one page. */
  pager?: PagerState
  /**
   * A scroll frame of fixed height with a sticky head, for a list inside a dialog: the dialog
   * keeps its size while the list is filtered. `emptyText` fills the frame without rows.
   */
  frame?: { height: number; headHeight: number; rowHeight: number; emptyText: string }
}

/**
 * A list of the administration: a table with fixed column widths and one-line cells from the
 * `md` breakpoint, a card list with the same words below it (guidelines 5.3).
 */
export default function AdminList<Row, F extends string = never>({
  label,
  rows,
  rowKey,
  rowLabel,
  columns,
  sort,
  rowTarget,
  rowActions,
  actionsWidth = 56,
  leading,
  isSelected,
  rowTone,
  minWidth,
  rowDetail,
  pager,
  frame,
}: AdminListProps<Row, F>) {
  const theme = useTheme()
  // Without `matchMedia` (tests, server rendering) the table is the form to assume.
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'), { defaultMatches: true })
  const rowSx = (row: Row, target: RowTarget | null) => {
    const tone = rowTone?.(row)
    return {
      ...(target && { cursor: 'pointer' }),
      ...(tone && { boxShadow: (t: Theme) => `inset 3px 0 0 ${t.palette[tone].main}` }),
    }
  }
  const titleColumn = columns.find((column) => column.card === 'title') ?? columns[0]
  const placeOf = (column: AdminListColumn<Row, F>) =>
    column === titleColumn ? 'title' : (column.card ?? 'fact')
  const pagerRow = pager ? <ListPager {...pager} /> : null
  const frameSx = frame && {
    height: frame.height,
    overflowY: 'auto',
    // Rules above and below mark the scroll region; a full frame is reserved for empty states.
    borderTop: 1,
    borderBottom: 1,
    borderColor: 'divider',
    '& thead tr': { height: frame.headHeight },
    '& tbody tr': { height: frame.rowHeight },
  }
  const frameEmpty = frame && rows.length === 0 && (
    <Typography
      sx={{
        fontSize: fontSize.text,
        color: 'text.secondary',
        px: 2,
        height: frame.rowHeight,
        display: 'flex',
        alignItems: 'center',
      }}
    >
      {frame.emptyText}
    </Typography>
  )

  if (!isDesktop) {
    const lines = columns.filter((column) => placeOf(column) === 'line')
    const facts = columns.filter((column) => placeOf(column) === 'fact')
    const cards = (
      <>
        <Box component="ul" aria-label={label} sx={{ listStyle: 'none', p: 0, m: 0 }}>
          {rows.map((row, index) => {
            const target = rowTarget?.(row) ?? null
            const title = titleColumn.cell(row, index)
            const detail = rowDetail?.(row)
            return (
              <Box
                component="li"
                key={rowKey(row)}
                onClick={target ? followRowLink : undefined}
                sx={{
                  ...listCardSx,
                  ...rowSx(row, target),
                  ...(rowTone?.(row) && { pl: 1.5 }),
                }}
              >
                <Box component="article" aria-label={rowLabel(row)}>
                  <>
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                      {leading && <Box sx={{ flex: 'none' }}>{leading.cell(row)}</Box>}
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        {target ? (
                          <RowLink target={target} label={rowLabel(row)}>
                            {title}
                          </RowLink>
                        ) : (
                          title
                        )}
                        {titleColumn.below?.(row, index)}
                        {lines.map((column) => {
                          const value = column.cell(row, index)
                          if (value === null || value === undefined || value === false) return null
                          return (
                            <Box key={column.id} sx={{ mt: 0.5, minWidth: 0 }}>
                              {value}
                            </Box>
                          )
                        })}
                      </Box>
                      {rowActions && (
                        <Stack
                          direction="row"
                          spacing={0.5}
                          sx={{ flex: 'none', alignItems: 'center' }}
                        >
                          {rowActions(row, index)}
                        </Stack>
                      )}
                    </Box>
                    {facts.length > 0 && (
                      <Box component="dl" sx={definitionListSx}>
                        {facts.map((column) => (
                          <Box key={column.id} sx={{ display: 'contents' }}>
                            <dt>{column.head}</dt>
                            <dd>{column.cell(row, index)}</dd>
                          </Box>
                        ))}
                      </Box>
                    )}
                    {detail && (
                      <Box data-row-detail="" sx={{ mt: 1.5, cursor: 'auto' }}>
                        {detail}
                      </Box>
                    )}
                  </>
                </Box>
              </Box>
            )
          })}
        </Box>
        {frameEmpty}
      </>
    )
    return (
      <>
        {frameSx ? (
          <Box role="region" tabIndex={0} aria-label={`${label}, scrollbar`} sx={frameSx}>
            {cards}
          </Box>
        ) : (
          cards
        )}
        {pagerRow}
      </>
    )
  }

  const table = (
    <Table
      size="small"
      stickyHeader={Boolean(frame)}
      aria-label={label}
      sx={{ ...adminTableSx, ...(minWidth && { minWidth }) }}
    >
      <TableHead>
        <TableRow>
          {leading && (
            <TableCell sx={{ width: leading.width, pl: 1.5, pr: 0 }}>
              <span style={visuallyHidden}>{leading.head}</span>
            </TableCell>
          )}
          {columns.map((column) =>
            column.sortFields && sort ? (
              <SortableHeadCell
                key={column.id}
                fields={column.sortFields}
                binding={sort}
                width={column.width}
                align={column.align}
              />
            ) : (
              <TableCell
                key={column.id}
                align={column.align}
                sx={column.width !== undefined ? { width: column.width } : undefined}
              >
                {column.head}
                {column.headNote && <span style={visuallyHidden}> {column.headNote}</span>}
              </TableCell>
            ),
          )}
          {rowActions && (
            <TableCell align="right" sx={{ width: actionsWidth }}>
              <span style={visuallyHidden}>Aktionen</span>
            </TableCell>
          )}
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map((row, index) => {
          const target = rowTarget?.(row) ?? null
          const detail = rowDetail?.(row)
          const hasDetail = detail !== null && detail !== undefined && detail !== false
          const columnCount = columns.length + (leading ? 1 : 0) + (rowActions ? 1 : 0)
          return (
            <Fragment key={rowKey(row)}>
              <TableRow
                hover={target !== null}
                selected={isSelected?.(row)}
                onClick={target ? followRowLink : undefined}
                sx={{
                  ...rowSx(row, target),
                  ...(hasDetail && { '& > td': { borderBottom: 0 } }),
                }}
              >
                <>
                  {leading && (
                    <TableCell sx={{ width: leading.width, pl: 1.5, pr: 0, py: 0.75 }}>
                      {leading.cell(row)}
                    </TableCell>
                  )}
                  {columns.map((column) => {
                    const value = column.cell(row, index)
                    const content = column.wrap ? value : cellContent(value)
                    return (
                      <TableCell
                        key={column.id}
                        align={column.align}
                        data-wrap={column.wrap ? '' : undefined}
                        sx={
                          column.align === 'right'
                            ? { fontVariantNumeric: 'tabular-nums' }
                            : undefined
                        }
                      >
                        {target && column === titleColumn ? (
                          <RowLink target={target} label={rowLabel(row)}>
                            {content}
                          </RowLink>
                        ) : (
                          content
                        )}
                        {column === titleColumn && column.below?.(row, index)}
                      </TableCell>
                    )
                  })}
                  {rowActions && (
                    <TableCell align="right" sx={{ py: 0.5 }}>
                      <Stack
                        direction="row"
                        spacing={0.5}
                        sx={{ alignItems: 'center', justifyContent: 'flex-end' }}
                      >
                        {rowActions(row, index)}
                      </Stack>
                    </TableCell>
                  )}
                </>
              </TableRow>
              {hasDetail && (
                <TableRow>
                  <TableCell colSpan={columnCount} data-row-detail-cell="">
                    {detail}
                  </TableCell>
                </TableRow>
              )}
            </Fragment>
          )
        })}
      </TableBody>
    </Table>
  )

  return (
    <>
      {frameSx ? (
        <TableContainer tabIndex={0} role="region" aria-label={`${label}, scrollbar`} sx={frameSx}>
          {table}
          {frameEmpty}
        </TableContainer>
      ) : minWidth ? (
        <TableContainer tabIndex={0} role="region" aria-label={`${label}, horizontal scrollbar`}>
          {table}
        </TableContainer>
      ) : (
        table
      )}
      {pagerRow}
    </>
  )
}
