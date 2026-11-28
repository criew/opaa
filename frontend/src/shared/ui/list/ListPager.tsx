import IconButton from '@mui/material/IconButton'
import Stack from '@mui/material/Stack'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import { fontSize } from '../../theme/tokens'

/**
 * A list paged by a known total or page count, or by a server that only says whether more
 * follows.
 */
export type PagerState = {
  page: number
  onPage: (page: number) => void
  disabled?: boolean
  /** Tells two pagers on one page apart; „Seiten“ otherwise. */
  label?: string
} & ({ total: number; size: number } | { pageCount: number } | { hasMore: boolean })

/**
 * The one form of paging (guidelines 5.3): „Seite 2 von 5" with arrows, bottom right - „Seite 2"
 * where the source knows no total. A list that fits on one page shows no pager; the count of the
 * list stands next to the page title.
 */
export function ListPager(props: PagerState) {
  const { page, onPage, disabled = false, label = 'Seiten' } = props
  const pageCount =
    'total' in props
      ? Math.max(1, Math.ceil(props.total / Math.max(props.size, 1)))
      : 'pageCount' in props
        ? Math.max(1, props.pageCount, page + 1)
        : null
  const hasNext =
    pageCount !== null ? page + 1 < pageCount : (props as { hasMore: boolean }).hasMore
  if (page === 0 && !hasNext) return null
  return (
    <Stack
      component="nav"
      aria-label={label}
      direction="row"
      spacing={1}
      sx={{ alignItems: 'center', justifyContent: 'flex-end', mt: 1.5 }}
    >
      <Typography sx={{ fontSize: fontSize.meta, color: 'text.secondary' }}>
        Seite {page + 1}
        {pageCount !== null && ` von ${pageCount}`}
      </Typography>
      <Tooltip title="Vorherige Seite">
        <span>
          <IconButton
            size="small"
            aria-label="Vorherige Seite"
            disabled={disabled || page === 0}
            onClick={() => onPage(page - 1)}
          >
            <ChevronLeftIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
      <Tooltip title="Nächste Seite">
        <span>
          <IconButton
            size="small"
            aria-label="Nächste Seite"
            disabled={disabled || !hasNext}
            onClick={() => onPage(page + 1)}
          >
            <ChevronRightIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
    </Stack>
  )
}
