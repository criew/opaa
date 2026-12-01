import type { ChangeEvent, ClipboardEvent, KeyboardEvent, Ref, RefObject } from 'react'
import TextField from '@mui/material/TextField'
import { ARRIVAL_FOCUS_ATTRIBUTE } from '@/shared/ui/a11y/routeFocus'
import { tipTrigger, tourAnchor } from '@/shared/ui/a11y/tourAnchor'
import { INPUT_LABEL } from './chatInputText'

interface ChatMessageFieldProps {
  fieldRef: Ref<HTMLDivElement>
  inputRef: RefObject<HTMLTextAreaElement | null>
  value: string
  placeholder: string
  onChange: (e: ChangeEvent<HTMLTextAreaElement>) => void
  onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => void
  onPaste: (e: ClipboardEvent<HTMLDivElement>) => void
  disabled: boolean
  /** Whether the space offers prompts in the '/' menu; the field then carries the prompts tip. */
  promptsOnOffer: boolean
  /** Id of the open listbox, absent while none is rendered. */
  listboxControls: string | undefined
  activeDescendant: string | undefined
  invalid: boolean
  /** Marks the field as the page's arrival focus target. */
  arrivalFocus: boolean
  describedBy: string | undefined
}

/** The borderless message field of the chat input row; the row's frame carries its focus. */
export default function ChatMessageField({
  fieldRef,
  inputRef,
  value,
  placeholder,
  onChange,
  onKeyDown,
  onPaste,
  disabled,
  promptsOnOffer,
  listboxControls,
  activeDescendant,
  invalid,
  arrivalFocus,
  describedBy,
}: ChatMessageFieldProps) {
  return (
    <TextField
      {...(promptsOnOffer ? { ...tourAnchor('prompts'), ...tipTrigger('space-prompts') } : {})}
      ref={fieldRef}
      fullWidth
      multiline
      maxRows={6}
      placeholder={placeholder}
      value={value}
      onChange={onChange}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      disabled={disabled}
      inputRef={inputRef}
      variant="standard"
      slotProps={{
        htmlInput: {
          // The textarea keeps its implicit textbox role: ARIA allows role=combobox only on
          // input-type elements (axe: aria-allowed-role), and aria-expanded is not valid on a
          // textbox. aria-controls + aria-activedescendant expose the open listbox.
          'aria-controls': listboxControls,
          'aria-autocomplete': 'list',
          'aria-activedescendant': activeDescendant,
          'aria-invalid': invalid,
          'aria-label': INPUT_LABEL,
          [ARRIVAL_FOCUS_ATTRIBUTE]: arrivalFocus ? '' : undefined,
          'aria-describedby': describedBy,
        },
      }}
      sx={{
        '& .MuiInputBase-root': {
          borderRadius: 0,
          background: 'none',
          px: 1.5,
          py: 1,
          alignItems: 'flex-start',
          '&::before, &::after': { display: 'none' },
        },
        '& textarea': {
          overflowY: 'auto !important',
          resize: 'none',
        },
        // The placeholder carries the prefix hint: text.secondary at full opacity keeps 4.5:1.
        '& textarea::placeholder': { color: 'text.secondary', opacity: 1 },
      }}
    />
  )
}
