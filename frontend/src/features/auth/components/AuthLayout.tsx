import type { ReactNode } from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import { alpha, keyframes, useTheme } from '@mui/material/styles'
import BrandMark from '@/shared/ui/BrandMark'
import NotificationHost from '@/shared/ui/feedback/NotificationHost'
import { useBrandingStore } from '@/shared/branding/brandingStore'
import { fontSize, navyRoles } from '@/shared/theme/tokens'
import bundledBackdropUrl from '../assets/login-backdrop.webp'

// One staged entrance for the form column (guidelines 4.5); the theme collapses it under
// prefers-reduced-motion.
const formReveal = keyframes`
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: none; }
`

/**
 * Fixed opacity of the scrim over an uploaded background image, whose brightness is unknown: at
 * this value the brand text reaches 4.5:1 even over pure white (AuthLayout.contrast.test.ts).
 */
export const LOGIN_BACKDROP_SCRIM_OPACITY = 0.82

/**
 * The backdrop OPAA ships for the brand area; an installation's uploaded image replaces it.
 * Origin, prompt and processing: docs/design/anmeldeseite-hintergrundbild.md.
 */
const DEFAULT_LOGIN_BACKDROP_URL = bundledBackdropUrl

/**
 * Opacity of the scrim over the bundled backdrop. Unlike an uploaded image this one is known:
 * AuthLayout.contrast.test.ts proves the 4.5:1 of brand name and claim against the least favourable
 * pixel the shipped file actually contains (measured by scripts/measure-login-backdrop.mjs and
 * pinned to the file's checksum) — which is what allows a lighter scrim than over uploads.
 */
export const LOGIN_BACKDROP_DEFAULT_SCRIM_OPACITY = 0.62

/** Opacity of the claim, the weaker text on the brand area and decisive for the contrast proof. */
export const LOGIN_CLAIM_OPACITY = 0.78

/** The installation's brand, large. */
function BrandPanel() {
  const claim = useBrandingStore((s) => s.branding.claim)
  return (
    <Box sx={{ maxWidth: 460 }}>
      {/* Larger than the brand in the sidebar: the login logo carries this area. */}
      <BrandMark logoHeight={96} variant="h4" preferLoginLogo />
      {claim && (
        <Typography
          sx={{
            mt: 2,
            fontSize: { md: fontSize.title, lg: fontSize.detailTitle },
            lineHeight: 1.5,
            color: alpha(navyRoles.fg1, LOGIN_CLAIM_OPACITY),
            maxWidth: '28ch',
          }}
        >
          {claim}
        </Typography>
      )}
    </Box>
  )
}

/**
 * The frame of every screen before the session: from `md` on the brand on navy left and the input
 * right (fixed 440 px reading width), below that one column with a small brand above the input.
 * The brand shows at every width: pages reached from an email must show whose installation asks.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  const theme = useTheme()
  // Only one of the two brands is rendered: a hidden duplicate would still be in the tree.
  const wide = useMediaQuery(theme.breakpoints.up('md'))
  const uploadedBackgroundUrl = useBrandingStore((s) => s.branding.loginBackgroundUrl)

  // The scrim is a two-stop gradient layered in the same background-image property, so no second
  // element is needed. Uploads get the worst-case scrim, the bundled backdrop its proven lighter one.
  const scrim = alpha(
    navyRoles.bg1,
    uploadedBackgroundUrl ? LOGIN_BACKDROP_SCRIM_OPACITY : LOGIN_BACKDROP_DEFAULT_SCRIM_OPACITY,
  )
  const panelBackgroundImage = `linear-gradient(${scrim}, ${scrim}), url("${uploadedBackgroundUrl ?? DEFAULT_LOGIN_BACKDROP_URL}")`

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: wide ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)',
        minHeight: '100vh',
      }}
    >
      {wide && (
        <Box
          component="header"
          data-testid="auth-brand-panel"
          sx={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            px: { md: 6, lg: 10 },
            py: 6,
            // Shown until the image loads; the contrast proof composites the scrim onto it.
            bgcolor: navyRoles.bg1,
            color: navyRoles.fg1,
            backgroundImage: panelBackgroundImage,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        >
          <BrandPanel />
        </Box>
      )}

      {/* The input column is the page's main landmark. */}
      <Box
        component="main"
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          px: { xs: 2.5, sm: 4 },
          py: { xs: 4, md: 6 },
          bgcolor: 'background.default',
        }}
      >
        <Box
          sx={{
            width: '100%',
            maxWidth: 440,
            animation: `${formReveal} 240ms ease-out both`,
          }}
        >
          {/* Without the brand area next to it, the input column carries the brand itself. */}
          {!wide && (
            <Box sx={{ mb: 3.5 }}>
              <BrandMark
                orientation="vertical"
                variant="h5"
                logoHeight={56}
                showClaim
                preferLoginLogo
              />
            </Box>
          )}
          {children}
        </Box>
      </Box>

      {/* The app-wide host lives in AppShell, which these screens never render (guidelines 5.9). */}
      <NotificationHost />
    </Box>
  )
}
