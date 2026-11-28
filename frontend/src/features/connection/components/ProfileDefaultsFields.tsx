import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'
import type { ProfileDefaultKey, ProfileDefaultKind } from '@/shared/api/types'
import FormField from '@/shared/ui/form/FormField'

interface ProfileDefaultsFieldsProps {
  defaultKeys: ProfileDefaultKey[]
  /** The values as text, by key; `''` or a missing key sets nothing. */
  values: Record<string, string>
  onChange: (key: string, value: string) => void
}

/** The declared defaults of a source type, each as one optional field for every library. */
export default function ProfileDefaultsFields({
  defaultKeys,
  values,
  onChange,
}: ProfileDefaultsFieldsProps) {
  return (
    <>
      <Typography variant="subtitle2" component="h3">
        Vorgaben für jede Bibliothek
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        Optional. Eine Vorgabe gilt für jede Bibliothek auf diesem Zugang und ersetzt deren eigene
        Einstellung.
      </Typography>
      {defaultKeys.map((key) => (
        <DefaultField
          key={key.key}
          defaultKey={key}
          value={values[key.key] ?? ''}
          onChange={(value) => onChange(key.key, value)}
        />
      ))}
    </>
  )
}

interface DefaultFieldProps {
  defaultKey: ProfileDefaultKey
  /** The value as text; `''` sets nothing, a yes/no is `'true'` or `'false'`. */
  value: string
  onChange: (value: string) => void
}

/** The options of a default chosen from a list: yes/no or the declared choices. */
function optionsOf(defaultKey: ProfileDefaultKey): Array<{ value: string; label: string }> | null {
  const kind: ProfileDefaultKind = defaultKey.kind
  switch (kind) {
    case 'TEXT':
      return null
    case 'BOOLEAN':
      return [
        { value: 'true', label: 'Ja' },
        { value: 'false', label: 'Nein' },
      ]
    case 'CHOICE':
      return defaultKey.choices.map((choice) => ({ value: choice, label: choice }))
    default: {
      const unknown: never = kind
      throw new Error(`Unknown profile default kind ${String(unknown)}`)
    }
  }
}

/** One field per declared default: text, yes/no or a choice, each with "Keine Vorgabe". */
function DefaultField({ defaultKey, value, onChange }: DefaultFieldProps) {
  const options = optionsOf(defaultKey)
  if (options === null) {
    return (
      <FormField
        label={defaultKey.label}
        size="small"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        helperText="Leer lassen, um nichts vorzugeben."
      />
    )
  }
  return (
    <FormField
      select
      label={defaultKey.label}
      size="small"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <MenuItem value="">
        <em>Keine Vorgabe</em>
      </MenuItem>
      {options.map((option) => (
        <MenuItem key={option.value} value={option.value}>
          {option.label}
        </MenuItem>
      ))}
    </FormField>
  )
}
