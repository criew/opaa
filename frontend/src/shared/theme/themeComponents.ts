import { alpha } from '@mui/material/styles'
import type { ThemeOptions } from '@mui/material/styles'
import type { SchemeRoles } from './tokens'
import {
  blue,
  controlHeight,
  focusRingOffsetPx,
  focusRingWidthPx,
  fontSize,
  fontWeight,
  gray,
  letterSpacing,
  navy,
  radius,
  shadow,
  white,
} from './tokens'

/** Line height of a field value and a button label: 20 px at the text step. */
const CONTROL_LINE_PX = 20

/** Guidelines 4.4/5.2: a framed input shows focus as its own outline at this width. */
export const FIELD_FOCUS_OUTLINE_PX = 2

/** What the component overrides take from the scheme and the resolved accent. */
interface OverrideContext {
  roles: SchemeRoles
  isDark: boolean
  accent: string
  accentFg: string
  accentSurface: string
  accentHover: string
  accentPress: string
  scrim: string
}

/**
 * The MUI component overrides of one scheme. One opaque focus ring for everything interactive,
 * in both schemes (guidelines 4.4): MUI components draw it through the theme's `focusVisible`,
 * the global rule below covers the rest.
 */
export function componentOverrides({
  roles,
  isDark,
  accent,
  accentFg,
  accentSurface,
  accentHover,
  accentPress,
  scrim,
}: OverrideContext): ThemeOptions['components'] {
  const focusRingStyle = (color: string) => ({
    outline: `${focusRingWidthPx}px solid ${color}`,
    outlineOffset: `${focusRingOffsetPx}px`,
  })
  return {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          backgroundColor: roles.bg1,
        },
        '*:focus-visible': focusRingStyle(accent),
        // A heading only a script focuses (page title, wizard step) is no control: it takes
        // the focus for the screen reader's announcement and shows no ring (guidelines 4.4).
        ':is(h1, h2, h3, h4, h5, h6)[tabindex="-1"]:focus': { outline: 'none' },
        // Motion collapses to state changes; smooth scrolling becomes instant (guidelines 4.5).
        '@media (prefers-reduced-motion: reduce)': {
          '*, *::before, *::after': {
            animationDuration: '0.01ms !important',
            animationIterationCount: '1 !important',
            transitionDuration: '0.01ms !important',
            scrollBehavior: 'auto !important',
          },
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
        },
        // Resting surfaces separate through borders, not shadows (guidelines 4.3).
        elevation1: {
          boxShadow: 'none',
          border: `1px solid ${roles.border}`,
        },
        elevation2: {
          boxShadow: shadow.floating,
          border: `1px solid ${roles.border}`,
        },
        elevation3: {
          boxShadow: shadow.floating,
          border: `1px solid ${roles.border}`,
        },
        elevation4: {
          boxShadow: shadow.floating,
          border: `1px solid ${roles.border}`,
        },
      },
    },
    MuiButton: {
      defaultProps: {
        disableElevation: true,
      },
      styleOverrides: {
        root: {
          borderRadius: radius.sm,
          minHeight: controlHeight.regular,
          paddingTop: 6,
          paddingBottom: 6,
          lineHeight: `${CONTROL_LINE_PX}px`,
          paddingLeft: 18,
          paddingRight: 18,
          variants: [
            {
              props: { variant: 'contained', color: 'primary' },
              style: {
                // The filled surface is accentSurface, never the accent: its label
                // (accentFg) is only guaranteed 4.5:1 there.
                backgroundColor: accentSurface,
                color: accentFg,
                '&:hover': {
                  backgroundColor: accentHover,
                },
                '&:active': {
                  backgroundColor: accentPress,
                },
              },
            },
            {
              props: { variant: 'outlined' },
              style: {
                borderColor: roles.borderStrong,
                color: roles.fg1,
                '&:hover': {
                  backgroundColor: roles.bg2,
                  borderColor: roles.borderStrong,
                },
                '&:active': {
                  backgroundColor: roles.bg3,
                },
              },
            },
            {
              props: { variant: 'text' },
              style: {
                '&:hover': {
                  backgroundColor: roles.bg2,
                },
                '&:active': {
                  backgroundColor: roles.bg3,
                },
              },
            },
          ],
        },
        sizeSmall: {
          minHeight: controlHeight.compact,
          fontSize: fontSize.text,
          paddingTop: 4,
          paddingBottom: 4,
        },
      },
    },
    // One height for every single-line field, whatever its MUI size (guidelines 5.2):
    // 8 px above and below a 20 px line, plus the 1 px outline drawn outside the box.
    MuiOutlinedInput: {
      styleOverrides: {
        input: {
          height: CONTROL_LINE_PX,
          lineHeight: `${CONTROL_LINE_PX}px`,
          paddingTop: (controlHeight.regular - CONTROL_LINE_PX) / 2,
          paddingBottom: (controlHeight.regular - CONTROL_LINE_PX) / 2,
        },
        multiline: {
          '& .MuiOutlinedInput-input': { height: 'auto', paddingTop: 0, paddingBottom: 0 },
          paddingTop: (controlHeight.regular - CONTROL_LINE_PX) / 2,
          paddingBottom: (controlHeight.regular - CONTROL_LINE_PX) / 2,
        },
        root: {
          // Field recipe: fields sit on the page surface with a hairline shadow, not on
          // a grey fill; the dark scheme separates through one surface step instead.
          backgroundColor: isDark ? roles.bg2 : roles.bg1,
          boxShadow: isDark ? 'none' : shadow.hairline,
          borderRadius: radius.sm,
          '& .MuiOutlinedInput-notchedOutline': {
            // The design draws inputs with the crisper gray-300 line.
            borderColor: isDark ? roles.borderStrong : gray[300],
          },
          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: roles.fg3,
          },
          // Focus shows as the field's own outline, 2px in accent, never as a ring around the
          // field: a ring would run through the floating label on its top edge. The outline
          // is absolutely positioned, so widening it moves nothing.
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: accent,
            borderWidth: FIELD_FOCUS_OUTLINE_PX,
          },
          // An error outranks hover and focus, also at 2px; the extra class raises specificity.
          // A disabled field keeps MUI's grey outline, even in error.
          '&.Mui-error:not(.Mui-disabled) .MuiOutlinedInput-notchedOutline': {
            borderColor: roles.danger,
          },
          '&.Mui-error.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: roles.danger,
            borderWidth: FIELD_FOCUS_OUTLINE_PX,
          },
        },
      },
    },
    // Helper text and error start at the field's left edge, under its label (guidelines 5.2).
    MuiFormHelperText: {
      styleOverrides: {
        root: { marginLeft: 0, marginRight: 0 },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        // Same heights as buttons: 36 px, compact 32 px around a 20 px line and a 1 px border.
        root: {
          fontSize: fontSize.text,
          lineHeight: `${CONTROL_LINE_PX}px`,
          paddingTop: (controlHeight.regular - CONTROL_LINE_PX - 2) / 2,
          paddingBottom: (controlHeight.regular - CONTROL_LINE_PX - 2) / 2,
        },
        sizeSmall: {
          paddingTop: (controlHeight.compact - CONTROL_LINE_PX - 2) / 2,
          paddingBottom: (controlHeight.compact - CONTROL_LINE_PX - 2) / 2,
        },
      },
    },
    MuiSelect: {
      styleOverrides: {
        select: { minHeight: CONTROL_LINE_PX, lineHeight: `${CONTROL_LINE_PX}px` },
      },
    },
    MuiInputLabel: {
      styleOverrides: {
        outlined: {
          '&:not(.MuiInputLabel-shrink)': {
            transform: `translate(14px, ${(controlHeight.regular - CONTROL_LINE_PX) / 2}px) scale(1)`,
          },
        },
      },
    },
    MuiAutocomplete: {
      styleOverrides: {
        inputRoot: {
          '&.MuiOutlinedInput-root': { paddingTop: 0, paddingBottom: 0 },
          '&.MuiOutlinedInput-root .MuiAutocomplete-input': {
            paddingTop: (controlHeight.regular - CONTROL_LINE_PX) / 2,
            paddingBottom: (controlHeight.regular - CONTROL_LINE_PX) / 2,
          },
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: {
          borderBottomColor: roles.border,
        },
        // Eyebrow-style column heads (guidelines 5.3).
        head: {
          fontSize: fontSize.label,
          fontWeight: fontWeight.medium,
          letterSpacing: letterSpacing.caps,
          textTransform: 'uppercase',
          color: roles.fg3,
        },
      },
    },
    /*
     * Expandable entries separate by a line, not a frame, so stacked ones read as a list.
     */
    MuiAccordion: {
      defaultProps: {
        disableGutters: true,
        elevation: 0,
        square: true,
      },
      styleOverrides: {
        root: {
          backgroundColor: 'transparent',
          backgroundImage: 'none',
          border: 0,
          borderBottom: `1px solid ${roles.border}`,
          borderRadius: 0,
          // MUI's own divider above the element is dropped - the bottom one carries them all.
          '&::before': { display: 'none' },
          '&:last-of-type': { borderBottom: 0 },
          '&.Mui-expanded': { margin: 0 },
        },
      },
    },
    MuiAccordionSummary: {
      styleOverrides: {
        root: {
          paddingLeft: 0,
          paddingRight: 0,
          '&.Mui-expanded': { minHeight: 48 },
        },
        content: { '&.Mui-expanded': { margin: '12px 0' } },
      },
    },
    MuiAccordionDetails: {
      styleOverrides: {
        root: { paddingLeft: 0, paddingRight: 0 },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: {
          '&:hover': {
            backgroundColor: roles.bg2,
          },
        },
      },
    },
    // The ground behind a floating layer recedes (darkening alone barely shows on the dark
    // scheme); `invisible` is excluded. The scrim is navy-900 in light, navy-950 in dark.
    MuiBackdrop: {
      styleOverrides: {
        root: {
          '&:not(.MuiBackdrop-invisible)': {
            backgroundColor: scrim,
            backdropFilter: 'blur(2px)',
          },
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: radius.md,
          border: `1px solid ${roles.border}`,
          boxShadow: shadow.overlay,
        },
      },
    },
    MuiMenu: {
      styleOverrides: {
        paper: {
          borderRadius: radius.md,
          border: `1px solid ${roles.border}`,
          boxShadow: shadow.floating,
        },
      },
    },
    MuiPopover: {
      styleOverrides: {
        paper: {
          borderRadius: radius.md,
          border: `1px solid ${roles.border}`,
          boxShadow: shadow.floating,
        },
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: {
          fontSize: fontSize.text,
          '&:hover': {
            backgroundColor: roles.bg2,
          },
          // The selected space sits on the blue-50 tint.
          '&.Mui-selected': {
            backgroundColor: isDark ? alpha(accent, 0.16) : blue[50],
          },
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: radius.pill,
          fontSize: fontSize.meta,
          fontWeight: fontWeight.medium,
          variants: [
            {
              // Filled primary chips (search-scope and filter chips - controls, never
              // labels) sit on the accent surface for the same 4.5:1 reason as contained
              // buttons.
              props: { variant: 'filled', color: 'primary' },
              style: {
                backgroundColor: accentSurface,
                color: accentFg,
              },
            },
          ],
        },
        outlined: {
          borderColor: roles.borderStrong,
          color: roles.fg2,
        },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          backgroundColor: isDark ? navy[600] : navy[700],
          color: isDark ? roles.fg1 : white,
          fontSize: fontSize.meta,
          borderRadius: radius.sm,
        },
      },
    },
    MuiLink: {
      styleOverrides: {
        root: {
          color: accent,
        },
      },
    },
  }
}
