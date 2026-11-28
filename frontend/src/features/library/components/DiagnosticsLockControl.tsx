import Alert from '@mui/material/Alert'
import { TextAction } from '@/shared/ui/DetailSection'
import ValueRow from '@/shared/ui/ValueRow'

interface DiagnosticsLockControlProps {
  locked: boolean
  canToggle: boolean
  saving: boolean
  error: string | null
  onToggle: () => void
  onDismissError: () => void
}

// The Diagnosesperre state (ADR-0065, Entscheidung 9e): visible to every reader of the library,
// togglable only by the responsible body. A 403 is shown verbatim; it names who may act.
export default function DiagnosticsLockControl({
  locked,
  canToggle,
  saving,
  error,
  onToggle,
  onDismissError,
}: DiagnosticsLockControlProps) {
  return (
    <ValueRow
      title="Suchdiagnose"
      value={locked ? 'Gesperrt für Suchdiagnosen anderer' : 'Nicht gesperrt'}
      action={
        canToggle ? (
          <TextAction onClick={onToggle} disabled={saving} context="Suchdiagnose">
            {locked ? 'Entsperren' : 'Sperren'}
          </TextAction>
        ) : undefined
      }
    >
      {error && (
        <Alert severity="error" onClose={onDismissError}>
          {error}
        </Alert>
      )}
    </ValueRow>
  )
}
