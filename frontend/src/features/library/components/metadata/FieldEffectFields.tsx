import Alert from '@mui/material/Alert'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'

/**
 * The Wirkstellen of a metadata field. A field must act in at least one of them; with neither the
 * warning says why the dialog does not submit.
 */
export default function FieldEffectFields({
  filter,
  onFilterChange,
  contextPrefix,
  onContextPrefixChange,
}: {
  filter: boolean
  onFilterChange: (filter: boolean) => void
  contextPrefix: boolean
  onContextPrefixChange: (contextPrefix: boolean) => void
}) {
  return (
    <>
      <FormControlLabel
        control={<Checkbox checked={filter} onChange={(e) => onFilterChange(e.target.checked)} />}
        label="Wirkt im Filter"
      />
      <FormControlLabel
        control={
          <Checkbox
            checked={contextPrefix}
            onChange={(e) => onContextPrefixChange(e.target.checked)}
          />
        }
        label="Wirkt im Kontextpräfix"
      />
      {!filter && !contextPrefix && (
        <Alert severity="warning">
          Jedes Feld muss mindestens im Filter oder im Kontextpräfix wirken.
        </Alert>
      )}
    </>
  )
}
