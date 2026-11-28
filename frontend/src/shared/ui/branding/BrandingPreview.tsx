import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import Typography from '@mui/material/Typography'
import { ThemeProvider } from '@mui/material/styles'
import { useMemo } from 'react'
import type { PaletteMode } from '@mui/material'
import { radius } from '@/shared/theme/tokens'
import { createAppTheme } from '@/shared/theme/theme'

interface BrandingPreviewProps {
  mode: PaletteMode
  productName: string
  claim: string
  primaryColor: string
  /** Logo to show; either the stored one or an object URL of the file about to be uploaded. */
  logoUrl?: string
}

/**
 * One scheme's live preview for the branding form, in its own {@link ThemeProvider} built by the
 * app's `createAppTheme` from the draft. The form shows light and dark side by side, as an accent
 * may fail in either.
 */
export default function BrandingPreview({
  mode,
  productName,
  claim,
  primaryColor,
  logoUrl,
}: BrandingPreviewProps) {
  const theme = useMemo(() => createAppTheme(mode, { primaryColor }), [mode, primaryColor])

  return (
    <ThemeProvider theme={theme}>
      {/* The one frame that stays in the area: it does not show a content block of the
         page but an image of the application - like a picture frame it says „this is a
         preview", not „this belongs together". */}
      <Box
        component="figure"
        // aria-hidden + inert: the form already exposes these values; inert also removes the
        // preview's buttons from the tab order.
        aria-hidden
        inert
        sx={{
          m: 0,
          p: 2.5,
          border: 1,
          borderColor: 'divider',
          borderRadius: `${radius.md}px`,
          bgcolor: 'background.default',
          color: 'text.primary',
          display: 'flex',
          flexDirection: 'column',
          gap: 1.5,
          height: '100%',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {logoUrl && (
            <Box
              component="img"
              src={logoUrl}
              alt=""
              height={28}
              sx={{ height: 28, width: 'auto', maxWidth: 120, objectFit: 'contain' }}
            />
          )}
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            {productName}
          </Typography>
        </Box>
        {claim && (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {claim}
          </Typography>
        )}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Button variant="contained" size="small">
            Fortfahren
          </Button>
          <Button variant="outlined" size="small">
            Abbrechen
          </Button>
          <Chip label="Fundstelle" size="small" color="primary" variant="outlined" />
        </Box>
      </Box>
    </ThemeProvider>
  )
}
