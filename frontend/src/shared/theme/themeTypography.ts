import type { ThemeOptions } from '@mui/material/styles'
import { fontFamily, fontSize, fontWeight, letterSpacing, lineHeight } from './tokens'

/** Every variant sits on one of the six type steps (guidelines 3.2). */
export const appTypography: ThemeOptions['typography'] = {
  fontFamily: fontFamily.sans,
  h1: {
    fontSize: fontSize.wizardTitle,
    fontWeight: fontWeight.semibold,
    lineHeight: lineHeight.tight,
    letterSpacing: letterSpacing.tight,
  },
  h2: {
    fontSize: fontSize.wizardTitle,
    fontWeight: fontWeight.semibold,
    lineHeight: lineHeight.tight,
    letterSpacing: letterSpacing.tight,
  },
  h3: {
    fontSize: fontSize.detailTitle,
    fontWeight: fontWeight.semibold,
    lineHeight: lineHeight.snug,
    letterSpacing: letterSpacing.tight,
  },
  h4: {
    fontSize: fontSize.title,
    fontWeight: fontWeight.semibold,
    lineHeight: lineHeight.snug,
  },
  h5: {
    fontSize: fontSize.title,
    fontWeight: fontWeight.semibold,
    lineHeight: lineHeight.snug,
  },
  h6: {
    fontSize: fontSize.title,
    fontWeight: fontWeight.semibold,
    lineHeight: lineHeight.snug,
  },
  body1: {
    fontSize: fontSize.text,
    lineHeight: 1.65,
    letterSpacing: letterSpacing.normal,
  },
  body2: {
    fontSize: fontSize.text,
    lineHeight: lineHeight.normal,
    letterSpacing: letterSpacing.normal,
  },
  subtitle1: {
    fontSize: fontSize.text,
    fontWeight: fontWeight.medium,
    lineHeight: lineHeight.snug,
  },
  subtitle2: {
    fontSize: fontSize.text,
    fontWeight: fontWeight.medium,
    lineHeight: lineHeight.snug,
  },
  caption: {
    fontSize: fontSize.meta,
    lineHeight: lineHeight.snug,
  },
  overline: {
    fontSize: fontSize.label,
    fontWeight: fontWeight.medium,
    letterSpacing: '0.12em',
    textTransform: 'uppercase',
    lineHeight: lineHeight.snug,
  },
  button: {
    fontSize: fontSize.text,
    fontWeight: fontWeight.medium,
    textTransform: 'none',
    letterSpacing: letterSpacing.normal,
  },
}
