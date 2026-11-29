import Box from '@mui/material/Box'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import CloseIcon from '@mui/icons-material/Close'
import { fontSize } from '@/shared/theme/tokens'
import { pathLabel, type SelectionItem } from './selection'
import { ellipsis } from './selectionParts'

interface SelectionReviewProps {
  draft: SelectionItem[]
  /** What stands in place of an empty selection. */
  emptyText: string
  onRemove: (key: string) => void
}

/** „Auswahl ansehen“: every chosen object over all levels, each with its way to remove it. */
export default function SelectionReview({ draft, emptyText, onRemove }: SelectionReviewProps) {
  return (
    <Box>
      {draft.length === 0 ? (
        <Typography sx={{ fontSize: fontSize.text, color: 'text.secondary', py: 2 }}>
          {emptyText}
        </Typography>
      ) : (
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }} aria-label="Ausgewählt">
          {draft.map((item) => (
            <Box
              component="li"
              key={item.key}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                py: 0.5,
                borderBottom: 1,
                borderColor: 'divider',
              }}
            >
              <Tooltip disableInteractive title={pathLabel(item)} placement="bottom-start">
                <Typography
                  sx={{ ...ellipsis, flex: 1, fontSize: fontSize.text, color: 'text.primary' }}
                >
                  {item.name}
                  {item.trail.length > 0 && (
                    <Box component="span" sx={{ color: 'text.secondary' }}>
                      {' · in '}
                      {item.trail.map((crumb) => crumb.name).join(' / ')}
                    </Box>
                  )}
                </Typography>
              </Tooltip>
              <Tooltip disableInteractive title="Entfernen">
                <IconButton
                  size="small"
                  aria-label={`„${item.name}“ entfernen`}
                  onClick={() => onRemove(item.key)}
                >
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  )
}
