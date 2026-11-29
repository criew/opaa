import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { fieldWidth, fontSize } from '@/shared/theme/tokens'
import type { Crumb } from './selection'
import { ellipsis } from './selectionParts'

interface SelectionBreadcrumbProps {
  rootLabel: string
  level: Crumb[]
  /** Opens `next`; a crumb leads back to the levels up to it. */
  onOpenLevel: (next: Crumb[]) => void
}

/** The levels of the selection dialog; the opened one is the current location, the others lead back. */
export default function SelectionBreadcrumb({
  rootLabel,
  level,
  onOpenLevel,
}: SelectionBreadcrumbProps) {
  return (
    <Box
      component="nav"
      aria-label="Ebenen"
      sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.5, mb: 1 }}
    >
      {[{ key: '', name: rootLabel }, ...level].map((crumb, i, all) => {
        const last = i === all.length - 1
        return (
          <Box
            key={crumb.key || 'root'}
            sx={{ display: 'flex', alignItems: 'center', minWidth: 0, maxWidth: '100%' }}
          >
            {i > 0 && (
              <Typography aria-hidden sx={{ color: 'text.secondary', px: 0.5 }}>
                /
              </Typography>
            )}
            <Tooltip disableInteractive title={crumb.name} enterDelay={600}>
              {last ? (
                <Typography
                  aria-current="location"
                  sx={{
                    ...ellipsis,
                    fontSize: fontSize.text,
                    fontWeight: 600,
                    maxWidth: { xs: fieldWidth.short, sm: fieldWidth.medium },
                  }}
                >
                  {crumb.name}
                </Typography>
              ) : (
                <Button
                  size="small"
                  onClick={() => onOpenLevel(level.slice(0, i))}
                  sx={{ minWidth: 0, px: 0.5, maxWidth: fieldWidth.short }}
                >
                  <Box component="span" sx={ellipsis}>
                    {crumb.name}
                  </Box>
                </Button>
              )}
            </Tooltip>
          </Box>
        )
      })}
    </Box>
  )
}
