import type { SxProps, Theme } from '@mui/material/styles'
import { fontSize, fontWeight, radius, shadow } from '@/shared/theme/tokens'
import { REGION_CLASS } from '../../utils/recognizedRegions'
import { PASSAGE_BAND_CLASS, PASSAGE_EDGE_CLASS, PASSAGE_LABEL_CLASS } from './passageMarks'

/**
 * The pages on the desk, and the marks on them: bands multiplied onto the page, so the text
 * stays dark on them, the Mittelblau edge, the label; a scan's frames in the same colours.
 */
export const pagesSx: SxProps<Theme> = (theme) => {
  const { band, edge, edgeFg } = theme.palette.documentView
  return {
    position: 'absolute',
    inset: 0,
    overflow: 'auto',
    '--page-margin': '16px auto',
    '--page-border': 'none',
    '& .pdfViewer': { pb: 10 },
    '& .pdfViewer .page': { boxShadow: shadow.floating, borderRadius: '2px' },
    // the spans only carry the passage for the search; the bands below draw it
    '& .textLayer .passage': { backgroundColor: 'transparent' },
    [`& .${PASSAGE_BAND_CLASS}`]: {
      position: 'absolute',
      zIndex: 1,
      pointerEvents: 'none',
      backgroundColor: band,
      mixBlendMode: 'multiply',
      borderRadius: '3px',
    },
    [`& .${PASSAGE_EDGE_CLASS}`]: {
      position: 'absolute',
      zIndex: 1,
      pointerEvents: 'none',
      backgroundColor: edge,
      borderRadius: '2px',
    },
    [`& .${REGION_CLASS}`]: {
      position: 'absolute',
      zIndex: 3,
      pointerEvents: 'none',
      boxSizing: 'border-box',
      border: `2px solid ${edge}`,
      borderRadius: '4px',
      backgroundColor: band,
      mixBlendMode: 'multiply',
    },
    [`& .${PASSAGE_LABEL_CLASS}`]: {
      position: 'absolute',
      left: 0,
      bottom: '100%',
      mb: 0.5,
      whiteSpace: 'nowrap',
      backgroundColor: edge,
      color: edgeFg,
      fontFamily: theme.typography.fontFamily,
      fontSize: fontSize.label,
      fontWeight: fontWeight.semibold,
      lineHeight: '16px',
      px: 1,
      borderRadius: `${radius.xs}px`,
      '&[data-place="margin"]': {
        left: 'auto',
        right: '100%',
        bottom: 'auto',
        top: 0,
        mb: 0,
        mr: 1,
      },
    },
    '@media (forced-colors: active)': {
      [`& .${PASSAGE_BAND_CLASS}`]: {
        backgroundColor: 'Mark',
        mixBlendMode: 'normal',
        opacity: 0.5,
      },
      [`& .${PASSAGE_EDGE_CLASS}`]: { backgroundColor: 'Highlight', forcedColorAdjust: 'none' },
      [`& .${REGION_CLASS}`]: { borderColor: 'Highlight', backgroundColor: 'transparent' },
      [`& .${PASSAGE_LABEL_CLASS}`]: {
        backgroundColor: 'Highlight',
        color: 'HighlightText',
        forcedColorAdjust: 'none',
      },
    },
  }
}
