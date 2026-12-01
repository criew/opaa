import type { ReactNode } from 'react'
import Box from '@mui/material/Box'
import visuallyHidden from '@mui/utils/visuallyHidden'
import { fontSize, iconSize } from '../../theme/tokens'

/**
 * The quiet paging buttons under a sidebar list („15 weitere“, „Weniger“): small text buttons
 * that never wrap their label.
 */
export const LIST_PAGING_BUTTON_SX = {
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
export function labelWithHiddenRest(visible: string, hiddenRest: string): ReactNode {
  return (
    <>
      {visible}{' '}
      <Box component="span" sx={visuallyHidden}>
        {hiddenRest}
      </Box>
    </>
  )
}

/** „15 weitere“ visibly, „15 weitere <many> anzeigen“ as the name; one reads „1 weiteren <one>“. */
export function revealMoreLabel(count: number, noun: { one: string; many: string }): ReactNode {
  return count === 1
    ? labelWithHiddenRest('1 weiteren', `${noun.one} anzeigen`)
    : labelWithHiddenRest(`${count} weitere`, `${noun.many} anzeigen`)
}
