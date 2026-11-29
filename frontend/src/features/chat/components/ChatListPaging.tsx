import type { ReactNode } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import visuallyHidden from '@mui/utils/visuallyHidden'
import { fontSize, iconSize } from '@/shared/theme/tokens'

/** The paging buttons under "Zuletzt verwendet": quiet, small, never wrapping their label. */
const PAGING_BUTTON_SX = {
  minHeight: 0,
  px: 0.75,
  py: 0.25,
  fontSize: fontSize.meta,
  whiteSpace: 'nowrap',
  '& .MuiButton-endIcon': { ml: 0.25 },
  '& .MuiButton-endIcon > svg': { fontSize: iconSize.sm },
} as const

/**
 * A visible label followed by a part only assistive technology reads. The separating space stays
 * outside the hidden part: as an absolute box it is a block, whose edge whitespace is dropped.
 */
function labelWithHiddenRest(visible: string, hiddenRest: string): ReactNode {
  return (
    <>
      {visible}{' '}
      <Box component="span" sx={visuallyHidden}>
        {hiddenRest}
      </Box>
    </>
  )
}

/** "15 weitere" visibly, "15 weitere Chats anzeigen" as the name. */
function revealMoreLabel(count: number): ReactNode {
  return count === 1
    ? labelWithHiddenRest('1 weiteren', 'Chat anzeigen')
    : labelWithHiddenRest(`${count} weitere`, 'Chats anzeigen')
}

interface ChatListPagingProps {
  /** How many more rows the next page reveals; nothing to reveal at 0. */
  more: number
  /** Whether more than the first page is revealed, so "Weniger" folds back. */
  canShowFewer: boolean
  onMore: () => void
  onFewer: () => void
}

/**
 * Short visible labels on one line each; the arrow carries "anzeigen", the hidden rest completes
 * the accessible name, which still starts with the visible text.
 */
export default function ChatListPaging({
  more,
  canShowFewer,
  onMore,
  onFewer,
}: ChatListPagingProps) {
  return (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        columnGap: 1,
        px: 0.25,
        mt: 0.5,
      }}
    >
      {more > 0 && (
        <Button
          variant="text"
          size="small"
          onClick={onMore}
          endIcon={<ExpandMoreIcon aria-hidden />}
          sx={PAGING_BUTTON_SX}
        >
          {revealMoreLabel(more)}
        </Button>
      )}
      {canShowFewer && (
        <Button
          variant="text"
          size="small"
          onClick={onFewer}
          endIcon={<ExpandLessIcon aria-hidden />}
          sx={{ ...PAGING_BUTTON_SX, ml: 'auto' }}
        >
          {labelWithHiddenRest('Weniger', 'anzeigen')}
        </Button>
      )}
    </Box>
  )
}
