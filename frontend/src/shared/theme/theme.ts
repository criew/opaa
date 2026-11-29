import { alpha, createTheme, darken } from '@mui/material/styles'
import type { Theme } from '@mui/material/styles'
import type { PaletteMode } from '@mui/material'
import { deriveAccentSurface, deriveAccentText } from '../utils/contrast'
import { deDE } from '@mui/material/locale'
import type { BrandingOverrides, DocumentViewRoles, SchemeRoles } from './tokens'
import {
  blue,
  darkRoles,
  documentViewDark,
  documentViewLight,
  focusRingOffsetPx,
  focusRingWidthPx,
  lightRoles,
  motion,
  navy,
  radius,
  railRoles,
  white,
} from './tokens'
import { componentOverrides, FIELD_FOCUS_OUTLINE_PX } from './themeComponents'
import { appTypography } from './themeTypography'

declare module '@mui/material/styles' {
  interface TypeBackground {
    /**
     * The scrim behind a floating layer of level 3 (guidelines 4.3), in the tone of the scheme.
     * Dialogs get it through MuiBackdrop; a layer without a backdrop, such as the quick tour's
     * cutout, reads it from here.
     */
    scrim: string
  }
  interface Palette {
    /** Desk, paper and passage mark of the document view (guidelines 2.3). */
    documentView: DocumentViewRoles
    /**
     * The filled action surface and its label (accent-surface/accent-fg, guidelines 2.2) for
     * controls that are no contained Button but must look like one, such as the chat's send button.
     */
    actionSurface: { main: string; hover: string; press: string; contrastText: string }
  }
  interface PaletteOptions {
    documentView?: DocumentViewRoles
    actionSurface?: { main: string; hover: string; press: string; contrastText: string }
  }
}

export const CHAT_MAX_WIDTH = '896px'

/**
 * Focus of a framed input area that is not an outlined field (the chat's message row): its 1px
 * border turns `color` and an inset shadow adds the second pixel, so the frame reaches the 2px of
 * a focused field without moving its content (guidelines 4.4).
 */
export function focusFrameStyle(color: string) {
  return {
    borderColor: color,
    boxShadow: `inset 0 0 0 ${FIELD_FOCUS_OUTLINE_PX - 1}px ${color}`,
  }
}

/**
 * Resolves the effective accent states. Without branding, the exact designed values
 * apply; a configured brand color derives hover (-8%), press (-16%) and the focus ring from
 * itself instead of falling back to the blue scale (guidelines 7).
 */
function resolveAccent(roles: SchemeRoles, branding?: BrandingOverrides) {
  const brandColor = branding?.primaryColor
  // The opaa standard colour counts as "not configured": the tokens then decide and split the
  // accent per scheme (blue-700 light, blue-400 dark). OPAA_BRANDING.primaryColor equals
  // blue[700] (pinned in theme.test.ts).
  if (!brandColor || brandColor.toUpperCase() === blue[700].toUpperCase()) {
    return {
      accent: roles.accent,
      accentFg: roles.accentFg,
      accentSurface: roles.accentSurface,
      accentHover: roles.accentHover,
      accentPress: roles.accentPress,
    }
  }
  // Filled action surfaces must carry accentFg (white) at >= 4.5:1, so the surface is the
  // bounded darkening of the configured colour - the colour itself where it is dark enough.
  // Hover/press derive from that surface, keeping the sampled -8%/-16% rhythm.
  const accentSurface = deriveAccentSurface(brandColor)
  return {
    // `accent` colours text, links and indicators and needs 4.5:1 against the scheme's grounds; a
    // configured house colour is moved away from the ground only as far as that requires. The
    // surface is not affected (`accentSurface` above).
    accent: deriveAccentText(brandColor, [roles.bg1, roles.bg2, roles.bg3]),
    // deriveAccentSurface guarantees white on the surface, whatever the scheme's own accentFg.
    accentFg: white,
    accentSurface,
    accentHover: darken(accentSurface, 0.08),
    accentPress: darken(accentSurface, 0.16),
  }
}

/**
 * Builds the app theme from the token layer - the only place where tokens are mapped onto
 * MUI. Both schemes are equally binding (guidelines, preamble); surfaces separate through
 * borders and surface steps, shadows are reserved for floating layers.
 */
export function createAppTheme(mode: PaletteMode, branding?: BrandingOverrides): Theme {
  return buildTheme(mode, mode === 'dark' ? darkRoles : lightRoles, branding)
}

/**
 * The global rail's theme: a step darker than the navy sidebar while the app
 * is light ({@link railRoles}), the dark scheme while it is dark - same rule as the
 * sidebar, one surface further left.
 */
export function createRailTheme(appMode: PaletteMode, branding?: BrandingOverrides): Theme {
  return buildTheme('dark', appMode === 'light' ? railRoles : darkRoles, branding)
}

function buildTheme(mode: PaletteMode, roles: SchemeRoles, branding?: BrandingOverrides): Theme {
  const isDark = mode === 'dark'
  const { accent, accentFg, accentSurface, accentHover, accentPress } = resolveAccent(
    roles,
    branding,
  )
  const scrim = isDark ? alpha(navy[950], 0.72) : alpha(navy[900], 0.42)

  return createTheme(
    {
      focusVisible: {
        outlineStyle: 'solid',
        outlineColor: accent,
        outlineWidth: focusRingWidthPx,
        outlineOffset: focusRingOffsetPx,
      },
      palette: {
        mode,
        primary: {
          main: accent,
          dark: accentPress,
          contrastText: accentFg,
        },
        secondary: {
          main: roles.fg2,
          contrastText: roles.bg1,
        },
        error: {
          main: roles.danger,
          dark: roles.dangerHover,
          light: roles.dangerSoft,
          contrastText: roles.bg1,
        },
        warning: {
          main: roles.warning.main,
          dark: roles.warning.hover,
          light: roles.warning.soft,
          contrastText: roles.bg1,
        },
        success: {
          main: roles.success.main,
          dark: roles.success.hover,
          light: roles.success.soft,
          contrastText: roles.bg1,
        },
        background: {
          default: roles.bg1,
          paper: roles.bg1,
          scrim,
        },
        divider: roles.border,
        documentView: isDark ? documentViewDark : documentViewLight,
        actionSurface: {
          main: accentSurface,
          hover: accentHover,
          press: accentPress,
          contrastText: accentFg,
        },
        text: {
          primary: roles.fg1,
          secondary: roles.fg2,
          disabled: roles.fg3,
        },
      },
      typography: appTypography,
      shape: {
        borderRadius: radius.md,
      },
      transitions: {
        duration: {
          shortest: motion.durationFastMs,
          shorter: motion.durationFastMs,
          short: motion.durationBaseMs,
          standard: motion.durationBaseMs,
          complex: motion.durationSlowMs,
          enteringScreen: motion.durationBaseMs,
          leavingScreen: motion.durationFastMs,
        },
        easing: {
          easeOut: motion.easeOut,
          easeInOut: motion.easeInOut,
        },
      },
      components: componentOverrides({
        roles,
        isDark,
        accent,
        accentFg,
        accentSurface,
        accentHover,
        accentPress,
        scrim,
      }),
      // German overrides of MUI's English defaults, aria-labels included.
    },
    deDE,
  )
}
