import type { Dispatch, KeyboardEvent, SetStateAction } from 'react'
import type { ActiveMention, MentionSuggestion } from './chatInputText'
import type { useChatActions } from './useChatActions'

interface ChatInputKeyContext {
  actions: Pick<
    ReturnType<typeof useChatActions>,
    'isOpen' | 'isInserting' | 'highlightedIndex' | 'dismiss' | 'moveHighlight'
  >
  chooseAction: (index: number) => void
  mention: ActiveMention | null
  suggestions: MentionSuggestion[]
  highlightedIndex: number
  setHighlightedIndex: Dispatch<SetStateAction<number>>
  selectSuggestion: (suggestion: MentionSuggestion) => void
  dismissMention: () => void
  send: () => void
}

/**
 * The chat input's keys: the open '/' selection first, then the '@' suggestions, then Enter to
 * send. While the '/' selection is open - loading, empty or failed alike - Enter never sends: the
 * '/' text is a command in the making, not a question. Escape turns it into plain text.
 */
export function handleChatInputKey(
  e: KeyboardEvent<HTMLDivElement>,
  {
    actions,
    chooseAction,
    mention,
    suggestions,
    highlightedIndex,
    setHighlightedIndex,
    selectSuggestion,
    dismissMention,
    send,
  }: ChatInputKeyContext,
) {
  if (actions.isOpen) {
    if (e.key === 'Escape') {
      e.preventDefault()
      actions.dismiss()
      return
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      actions.moveHighlight(e.key === 'ArrowDown' ? 1 : -1)
      return
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (actions.highlightedIndex >= 0) chooseAction(actions.highlightedIndex)
      return
    }
  }
  if (actions.isInserting && e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    return
  }
  if (mention !== null) {
    if (e.key === 'Escape') {
      e.preventDefault()
      dismissMention()
      return
    }
    if (suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setHighlightedIndex((i) => (i + 1 >= suggestions.length ? 0 : i + 1))
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setHighlightedIndex((i) => (i - 1 < 0 ? suggestions.length - 1 : i - 1))
        return
      }
      if (e.key === 'Enter' && highlightedIndex >= 0) {
        e.preventDefault()
        selectSuggestion(suggestions[highlightedIndex])
        return
      }
    }
  }

  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    send()
  }
}
