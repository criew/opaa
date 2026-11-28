import { useEffect, useRef } from 'react'
import { Link as RouterLink } from 'react-router'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import FormControlLabel from '@mui/material/FormControlLabel'
import Link from '@mui/material/Link'
import Stack from '@mui/material/Stack'
import Switch from '@mui/material/Switch'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { mailStatusOf, useMailStore } from '@/features/mail'
import { fontSize } from '@/shared/theme/tokens'
import FormField from '@/shared/ui/form/FormField'
import LoadingState from '@/shared/ui/states/LoadingState'

interface LockoutFieldProps {
  id: string
  label: string
  /** The draft; `null` while the factory default applies. */
  value: string | null
  stored: number | null | undefined
  inForce: number
  factory: number
  /** The factory default as it applies within the limits of the operation. */
  factoryInForce: number
  range: string
  resetLabel: string
  disabled: boolean
  onChange: (value: string | null) => void
}

/** Why the field shows its value: factory default, own value, or a stored value the limit bounds. */
function lockoutHint({ value, stored, inForce, factory, range }: LockoutFieldProps): string {
  if (value === null) return `Werkseinstellung; ${range} (Grenze des Betriebs)`
  if (stored != null && Number(value) === stored && stored !== inForce) {
    return `Gespeichert, wirkt aber nur als ${inForce} (Grenze des Betriebs)`
  }
  return `Eigener Wert (Werkseinstellung: ${factory}); ${range} (Grenze des Betriebs)`
}

/**
 * One value of the lockout after failed sign-ins (ADR-0060, Entscheidung 17): the operation sets
 * its limits, the administration a value within them or the factory default.
 */
export function LockoutField(props: LockoutFieldProps) {
  const { id, label, value, factoryInForce, resetLabel, disabled, onChange } = props
  const inputRef = useRef<HTMLInputElement>(null)
  // The reset button disappears with the own value; the focus goes to the field it reset.
  function resetToFactory() {
    onChange(null)
    inputRef.current?.focus()
  }
  return (
    <Box>
      <FormField
        label={label}
        id={id}
        inputRef={inputRef}
        fullWidth
        size="small"
        type="number"
        value={value ?? String(factoryInForce)}
        onChange={(e) => onChange(e.target.value)}
        helperText={lockoutHint(props)}
      />
      {value !== null && (
        <Button
          size="small"
          sx={{ mt: 0.5 }}
          aria-label={resetLabel}
          disabled={disabled}
          onClick={resetToFactory}
        >
          Werkseinstellung
        </Button>
      )}
    </Box>
  )
}

export function SmtpStatusLine() {
  const settings = useMailStore((s) => s.settings)
  const loadSettings = useMailStore((s) => s.loadSettings)

  useEffect(() => {
    if (!settings) void loadSettings()
  }, [settings, loadSettings])

  const status = settings ? mailStatusOf(settings) : null
  const usable = status?.kind === 'SUCCESS' || status?.kind === 'UNTESTED'

  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <Box
        aria-hidden="true"
        sx={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          flex: 'none',
          bgcolor: !status ? 'text.disabled' : usable ? 'success.main' : 'warning.main',
        }}
      />
      <Typography component="span" sx={{ fontSize: fontSize.meta }}>
        E-Mail-Versand: {status ? status.headline : <LoadingState shape="inline" />}
      </Typography>
      <Typography component="span" sx={{ fontSize: fontSize.meta, color: 'text.secondary' }}>
        ·{' '}
        <Link component={RouterLink} to="/admin/mail/server">
          E-Mail-Einstellungen
        </Link>
      </Typography>
      {status && !usable && (
        <Typography component="span" sx={{ fontSize: fontSize.meta, color: 'text.secondary' }}>
          · Einladungen und Rücksetzlinks werden dann zur Übergabe angezeigt.
        </Typography>
      )}
    </Stack>
  )
}

interface LinkFlowSwitchProps {
  label: string
  checked: boolean
  disabled: boolean
  /** Set while the flow cannot be switched on at all - the switch is then locked with this hint. */
  lockedHint: string | null
  /** Set while the flow is switched on but has no effect - the switch says so instead of lying. */
  ineffectiveHint: string | null
  onChange: (next: boolean) => void
}

/**
 * One of the two switches that need a link: disabled without `OPAA_PUBLIC_BASE_URL`, with the
 * reason as tooltip (ADR-0033, Entscheidung 10); otherwise no tooltip, so no empty `aria-label`.
 */
export function LinkFlowSwitch({
  label,
  checked,
  disabled,
  lockedHint,
  ineffectiveHint,
  onChange,
}: LinkFlowSwitchProps) {
  const control = (
    <FormControlLabel
      control={
        <Switch
          checked={checked}
          disabled={disabled || lockedHint !== null}
          onChange={(e) => onChange(e.target.checked)}
        />
      }
      label={label}
    />
  )
  return (
    <Box>
      {lockedHint === null ? (
        control
      ) : (
        <Tooltip title={lockedHint}>
          <span>{control}</span>
        </Tooltip>
      )}
      {ineffectiveHint !== null && (
        <Typography sx={{ fontSize: fontSize.meta, color: 'text.secondary', ml: 6, mt: -0.5 }}>
          {ineffectiveHint}
        </Typography>
      )}
    </Box>
  )
}
