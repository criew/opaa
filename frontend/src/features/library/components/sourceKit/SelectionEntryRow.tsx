import Box from '@mui/material/Box'
import Checkbox from '@mui/material/Checkbox'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import { fontSize } from '@/shared/theme/tokens'
import PathLabel from '../sourceCore/PathLabel'
import type { BrowseEntry } from './selection'
import { ellipsis } from './selectionParts'

interface SelectionEntryRowProps {
  entry: BrowseEntry
  checked: boolean
  /** Something below the entry is chosen, the entry itself is not. */
  mixed: boolean
  /** A chosen level above covers the entry: it shows ticked and cannot change. */
  covered: boolean
  onToggle: () => void
  onOpen: () => void
}

/**
 * One row of a listed level: checkbox, name and the chevron to the level below. One tab stop per
 * entry: where the name opens, the chevron is a pointer target.
 */
export default function SelectionEntryRow({
  entry,
  checked,
  mixed,
  covered,
  onToggle,
  onOpen,
}: SelectionEntryRowProps) {
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 0.5,
        minHeight: 40,
        borderBottom: 1,
        borderColor: 'divider',
        '&:hover': { bgcolor: 'action.hover' },
      }}
    >
      {entry.selectable ? (
        <Checkbox
          size="small"
          checked={checked || covered}
          indeterminate={!checked && !covered && mixed}
          disabled={covered || (Boolean(entry.blocked) && !checked)}
          title={entry.blocked}
          onChange={onToggle}
          slotProps={{
            input: {
              'aria-label': entry.name,
              ...(!checked && !covered && mixed ? { 'aria-checked': 'mixed' as const } : {}),
            },
          }}
        />
      ) : (
        <Box sx={{ width: 38, flexShrink: 0 }} />
      )}
      <Box sx={{ flex: 1, minWidth: 0, py: entry.blocked ? 0.5 : 0 }}>
        <Typography
          component={entry.openable && !entry.selectable ? 'button' : 'span'}
          {...(entry.openable && !entry.selectable ? { type: 'button' } : {})}
          aria-label={entry.openable && !entry.selectable ? `„${entry.name}“ öffnen` : undefined}
          onClick={entry.openable && !entry.selectable ? onOpen : undefined}
          sx={{
            ...ellipsis,
            display: 'block',
            width: '100%',
            fontSize: fontSize.text,
            textAlign: 'left',
            border: 0,
            bgcolor: 'transparent',
            color: 'text.primary',
            p: 0,
            font: 'inherit',
            cursor: entry.openable && !entry.selectable ? 'pointer' : 'default',
          }}
        >
          <PathLabel path={entry.name} />
        </Typography>
      </Box>
      {entry.openable && (
        <Tooltip disableInteractive title="Öffnen">
          <IconButton
            aria-label={`„${entry.name}“ öffnen`}
            {...(!entry.selectable ? { tabIndex: -1, 'aria-hidden': true } : {})}
            onClick={onOpen}
          >
            <ChevronRightIcon />
          </IconButton>
        </Tooltip>
      )}
    </Box>
  )
}
