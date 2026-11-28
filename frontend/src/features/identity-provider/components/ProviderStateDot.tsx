import Box from '@mui/material/Box'
import type { ProviderState } from './oidcProviderState'

/** A provider's decorative state dot; the word always stands next to it. */
export default function ProviderStateDot({ state }: { state: ProviderState }) {
  return (
    <Box
      component="span"
      aria-hidden="true"
      sx={{
        width: 8,
        height: 8,
        borderRadius: '50%',
        flex: 'none',
        bgcolor:
          state === 'reachable'
            ? 'success.main'
            : state === 'unreachable'
              ? 'error.main'
              : 'text.disabled',
      }}
    />
  )
}
