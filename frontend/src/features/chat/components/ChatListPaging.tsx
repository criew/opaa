import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import {
  LIST_PAGING_BUTTON_SX as PAGING_BUTTON_SX,
  labelWithHiddenRest,
  revealMoreLabel,
} from '@/shared/ui/list/listPaging'

const CHATS = { one: 'Chat', many: 'Chats' }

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
          {revealMoreLabel(more, CHATS)}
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
