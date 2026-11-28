import { useId, type ReactNode } from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import SectionHead from './SectionHead'
import { fontSize, readingWidth } from '../theme/tokens'
import { SECTION_GAP_SELECTOR } from './sectionGap'

interface PageSectionProps {
  /** The section's head - monospace, spaced, on a hairline. Names the section for assistive tech. */
  title: string
  /** One sentence under the head, where the section needs an explanation. */
  description?: ReactNode
  /** The section's own action, on the baseline of the head. */
  action?: ReactNode
  /** `h3` where the section sits under another head. */
  headingLevel?: 'h2' | 'h3'
  children: ReactNode
}

/**
 * A section of an administration page: heading on a hairline, content below - no box. Structure
 * comes from typography, white space and lines; frames stay on inputs, buttons, dialogs and the
 * empty state. A `section` with `aria-labelledby` on the heading.
 */
export default function PageSection({
  title,
  description,
  action,
  headingLevel = 'h2',
  children,
}: PageSectionProps) {
  // `useId` instead of a module counter: stable across renders and unique even when
  // two sections carry the same title.
  const headId = useId()
  return (
    <Box
      component="section"
      aria-labelledby={headId}
      sx={{ mb: 4, [SECTION_GAP_SELECTOR]: { mt: 4 } }}
    >
      {action ? (
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 2,
            flexWrap: 'wrap',
            borderBottom: 1,
            borderColor: 'divider',
            pb: 1,
            mb: description ? 1 : 2,
          }}
        >
          <SectionHead id={headId} component={headingLevel} underline={false}>
            {title}
          </SectionHead>
          <Box sx={{ flex: 'none' }}>{action}</Box>
        </Box>
      ) : (
        <Box sx={{ mb: description ? -1 : 0 }}>
          <SectionHead id={headId} component={headingLevel}>
            {title}
          </SectionHead>
        </Box>
      )}
      {description && (
        <Typography
          sx={{ fontSize: fontSize.meta, color: 'text.secondary', mb: 2, maxWidth: readingWidth }}
        >
          {description}
        </Typography>
      )}
      {children}
    </Box>
  )
}
