import { useState } from 'react'
import Autocomplete from '@mui/material/Autocomplete'
import Box from '@mui/material/Box'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import PublicIcon from '@mui/icons-material/Public'
import GroupsIcon from '@mui/icons-material/Groups'
import type { SelectableGroupResponse } from '@/shared/api/types'
import { useGroupSearch } from '../hooks/useGroupSearch'
import { groupDetailLine, groupLabel } from './subjectSelection'
import { fontSize } from '@/shared/theme/tokens'

interface GroupPickerProps {
  /** The input field's screen reader name — German like every visible text. */
  ariaLabel: string
  placeholder: string
  value: SelectableGroupResponse | null
  onChange: (value: SelectableGroupResponse | null) => void
  /** Groups no longer eligible here (already a member or already entitled). */
  excludedGroupIds?: string[]
  /** Identifier of the input field, so that an own label (`htmlFor`) has a target. */
  inputId?: string
}

/**
 * The group search of the subject picker (ADR-0036 Entscheidung 9). Every row carries the origin,
 * an external provider's group also an icon; an ineffective group stays visible but cannot be
 * chosen, with the reason.
 */
export default function GroupPicker({
  ariaLabel,
  placeholder,
  value,
  onChange,
  excludedGroupIds = [],
  inputId,
}: GroupPickerProps) {
  const { query, setQuery, groups, isLoading, error } = useGroupSearch()
  // The searched text; after a choice the field shows the label, which is no new request.
  const [inputText, setInputText] = useState('')
  const options = groups.filter((group) => !excludedGroupIds.includes(group.id))

  return (
    <Autocomplete
      options={options}
      filterOptions={(option) => option}
      getOptionLabel={(option) => groupLabel(option)}
      getOptionDisabled={(option) => !option.selectable}
      loading={isLoading}
      noOptionsText={
        error ??
        (query.trim().length < 2 ? 'Mindestens zwei Zeichen eingeben' : 'Keine Gruppe gefunden')
      }
      value={value}
      onChange={(_event, next) => onChange(next)}
      inputValue={inputText}
      onInputChange={(_event, next, reason) => {
        // Only typed text is a new request: 'selectOption' and 'reset' set the text to the
        // chosen label, 'clear' empties both.
        setInputText(next)
        if (reason === 'input') setQuery(next)
        else if (reason === 'clear') setQuery('')
      }}
      isOptionEqualToValue={(option, selected) => option.id === selected.id}
      renderOption={(props, option) => {
        const { key, ...optionProps } = props as typeof props & { key: string }
        return (
          <Box component="li" key={key} {...optionProps}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start', width: '100%' }}>
              {option.provider?.external ? (
                <PublicIcon
                  fontSize="small"
                  color="warning"
                  titleAccess="Gruppe eines externen Anbieters"
                  sx={{ mt: 0.25 }}
                />
              ) : (
                <GroupsIcon fontSize="small" color="disabled" sx={{ mt: 0.25 }} />
              )}
              <Stack spacing={0}>
                <Typography sx={{ fontSize: fontSize.text }}>{groupLabel(option)}</Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {groupDetailLine(option)}
                </Typography>
              </Stack>
            </Stack>
          </Box>
        )
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          id={inputId ?? params.id}
          placeholder={placeholder}
          slotProps={{
            ...params.slotProps,
            htmlInput: { ...params.slotProps.htmlInput, 'aria-label': ariaLabel },
          }}
        />
      )}
      size="small"
      sx={{ minWidth: 280, flex: 1 }}
    />
  )
}
