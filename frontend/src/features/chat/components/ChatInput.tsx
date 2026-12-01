import type { ChangeEvent, KeyboardEvent } from 'react'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import ClickAwayListener from '@mui/material/ClickAwayListener'
import Paper from '@mui/material/Paper'
import Popper from '@mui/material/Popper'
import { alpha } from '@mui/material/styles'
import { darkRoles, gray, iconSize, shadow } from '@/shared/theme/tokens'
import IconButton from '@mui/material/IconButton'
import StopIcon from '@mui/icons-material/Stop'
import { CHAT_MAX_WIDTH, focusFrameStyle } from '@/shared/theme/theme'
import type { ChatAttachmentRef } from '@/shared/api/types'
import { useAuthStore } from '@/shared/session/authStore'
import { useFeatureEnabled } from '@/shared/session/useFeatureEnabled'
import { tourAnchor } from '@/shared/ui/a11y/tourAnchor'
import { QUESTION_MAX_LENGTH, useChatStore } from '../stores/chatStore'
import { SpaceKnowledgeNotice } from '@/features/space'
import { useChatAttachmentDraft } from '../hooks/useChatAttachmentDraft'
import AttachFilesButton from './AttachFilesButton'
import { ChatAttachmentDraftChips } from './ChatAttachmentChips'
import ChatActionMenu from './ChatActionMenu'
import ChatInputFooter from './ChatInputFooter'
import ChatMessageField from './ChatMessageField'
import ChatScopeChipBar from './ChatScopeChipBar'
import DictationControl from './DictationControl'
import DictationField from './DictationField'
import MentionSuggestionList from './MentionSuggestionList'
import SendButton from './SendButton'
import { handleChatInputKey } from './chatInputKeys'
import { actionOptionId, activeChatActionSources } from './chatActions'
import type { ChatActionMark, ChatActionSource } from './chatActions'
import { CHAT_ACTION_SOURCES } from './chatActionSources'
import { useAttachmentDrop } from './useAttachmentDrop'
import { usePromptsOnOffer } from './usePromptsOnOffer'
import { useChatActions } from './useChatActions'
import { useChatMetadataFilterChips } from './useChatMetadataFilterChips'
import { useDictatedInput } from './useDictatedInput'
import { useMentionSuggestions } from './useMentionSuggestions'
import { useChatAgentChoice } from './useChatAgentChoice'
import type { ChosenAgent } from './agentFollowUp'
import { useNarrowField } from './useNarrowField'
import { useReturnedQuestion } from './useReturnedQuestion'
import { useSpaceLibraryScope } from './useSpaceLibraryScope'
import {
  COMPACT_PLACEHOLDER_WIDTH,
  inputHint,
  inputPlaceholder,
  lengthCounterText,
  withRestoredQuestion,
} from './chatInputText'

/**
 * What became of a sent message; `restoreDraft` hands a refused question back to the input, and
 * `onRestored` is called once it is actually back there.
 */
export interface SendOutcome {
  restoreDraft?: string
  onRestored?: () => void
  /** The question's agent comes back with the draft. */
  keepAgent?: boolean
}

interface ChatInputProps {
  /**
   * `usedPrompt` is the prompt the message was built from, absent when none is marked;
   * `attachments` are the ready files sent along, absent when there are none.
   */
  onSend: (
    message: string,
    usedPrompt?: ChatActionMark,
    attachments?: ChatAttachmentRef[],
    agent?: ChosenAgent,
  ) => void | SendOutcome | Promise<void | SendOutcome>
  /** Locks the whole input, typing included. */
  disabled?: boolean
  /**
   * An answer is still being generated: sending and changing the search scope are locked, so the
   * running answer keeps the scope it was asked with; typing the next question stays possible.
   */
  answerPending?: boolean
  /** Ends the pending answer; while one is pending, the send button turns into this one. */
  onCancelAnswer?: () => void
  /** A question refused while another chat was shown; put into the input if it is empty. */
  returnedQuestion?: SendOutcome | null
  /** Called once `returnedQuestion` has been handled, whether it was taken or not. */
  onReturnedQuestionHandled?: () => void
  /**
   * What the '/' menu collects; by default every registered source. A source behind a
   * switched-off feature contributes nothing either way (ADR-0044).
   */
  actionSources?: readonly ChatActionSource[]
  /**
   * Takes the focus whenever this changes to a value other than null, and marks the input as the
   * page's arrival focus target meanwhile - a new chat opens ready for its first question.
   */
  focusRequest?: string | null
  /** The AI notice line under the input; off where the surface shows the notice already. */
  showAiNotice?: boolean
  /** An agent the latest answer waits on, chosen once per key (see `useChatAgentChoice`). */
  followUpAgent?: { key: string; agent: ChosenAgent } | null
}

export default function ChatInput({
  onSend,
  disabled = false,
  answerPending = false,
  onCancelAnswer,
  returnedQuestion = null,
  onReturnedQuestionHandled,
  actionSources = CHAT_ACTION_SOURCES,
  focusRequest = null,
  showAiNotice = true,
  followUpAgent = null,
}: ChatInputProps) {
  const [value, setValue] = useState('')
  const mountedRef = useRef(true)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const [inputBoxEl, setInputBoxEl] = useState<HTMLDivElement | null>(null)
  const wasDisabled = useRef(false)
  const mentionListboxId = useId()
  const actionListboxId = useId()
  const lengthCounterId = useId()
  const hintId = useId()
  const [fieldEl, setFieldEl] = useState<HTMLDivElement | null>(null)
  const compactPlaceholder = useNarrowField(fieldEl, COMPACT_PLACEHOLDER_WIDTH)
  const questionLength = value.trim().length
  const questionTooLong = questionLength > QUESTION_MAX_LENGTH
  const lengthCounter = lengthCounterText(questionLength)
  const sendLocked = disabled || answerPending
  // The running answer keeps the scope it was asked with.
  const scopeLocked = sendLocked

  // The chip bar is the only search-scope control: 'all' is @Space-Wissen, 'libraries' concrete
  // chips, 'none' an emptied bar with a way back. The server enforces the space's boundary too.
  const scope = useChatStore((s) => s.scope)
  const setScopeAll = useChatStore((s) => s.setScopeAll)
  const referencedLibraryIds = useChatStore((s) => s.referencedLibraryIds)
  const addReferencedLibrary = useChatStore((s) => s.addReferencedLibrary)
  const removeReferencedLibrary = useChatStore((s) => s.removeReferencedLibrary)
  const clearScope = useChatStore((s) => s.clearScope)
  // The chat's sticky core-field filter, shown as removable chips next to the scope chips
  // and set through the popover - never derived from the question.
  const chatId = useChatStore((s) => s.chatId)
  const metadataFilter = useChatStore((s) => s.metadataFilter)
  const setMetadataFilter = useChatStore((s) => s.setMetadataFilter)

  // '/' at the start of a line opens the actions of every active source - a prompt, for one: its
  // text lands in the input, marked by a removable chip; sending stays a separate action.
  const userName = useAuthStore((s) => s.user?.displayName ?? s.user?.email ?? '')
  const features = useAuthStore((s) => s.features)
  const activeSources = useMemo(
    () => activeChatActionSources(actionSources, features),
    [actionSources, features],
  )
  const insertActionText = useCallback((range: { start: number; end: number }, text: string) => {
    setValue((current) => `${current.slice(0, range.start)}${text}${current.slice(range.end)}`)
    const caret = range.start + text.length
    requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.setSelectionRange(caret, caret)
    })
  }, [])
  const actionSpaceId = useChatStore((s) => s.spaceId)
  const actions = useChatActions({
    sources: activeSources,
    spaceId: actionSpaceId,
    userName,
    insertText: insertActionText,
  })
  const promptsOnOffer = usePromptsOnOffer(activeSources, actionSpaceId, userName)
  const hint = inputHint(answerPending, actions.enabled)

  // Files dropped, pasted or picked go up at once and are read while the question is written;
  // the question waits until every one of them is ready or removed.
  const uploadsEnabled = useFeatureEnabled('chatUpload') && actionSpaceId !== null
  const draft = useChatAttachmentDraft(uploadsEnabled ? actionSpaceId : null)
  const attachmentsPending = draft.busy || draft.blocked
  const {
    dragActive,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handlePaste,
    handleFilesPicked,
  } = useAttachmentDrop({ uploadsEnabled, disabled, add: draft.add })

  useReturnedQuestion({ returnedQuestion, value, setValue, onHandled: onReturnedQuestionHandled })

  const { chatSpaceId, spaceRole, spaceLibraries, knowledgeGap, libraryChips, scopeNotice } =
    useSpaceLibraryScope(scope, referencedLibraryIds)
  const { agents, agent, chooseAgent, clearAgent } = useChatAgentChoice(chatSpaceId, followUpAgent)
  const {
    mention,
    highlightedIndex,
    setHighlightedIndex,
    suggestions,
    closeMention,
    selectSuggestion,
    trackMention,
    dismissMention,
    resetMention,
  } = useMentionSuggestions({
    value,
    setValue,
    inputRef,
    spaceLibraries,
    scope,
    referencedLibraryIds,
    setScopeAll,
    addReferencedLibrary,
    agents,
    chosenAgentId: agent?.id ?? null,
    chooseAgent,
  })

  useEffect(() => {
    if (wasDisabled.current && !disabled) {
      inputRef.current?.focus()
    }
    wasDisabled.current = disabled
  }, [disabled])

  useEffect(() => {
    if (focusRequest !== null) inputRef.current?.focus()
  }, [focusRequest])

  const {
    filterScope,
    metadataEnabled,
    filterOptions,
    documentTypeChipLabel,
    dateChip,
    removeDocumentTypeFilter,
    removeDateFilter,
  } = useChatMetadataFilterChips({
    chatId,
    chatSpaceId,
    scope,
    referencedLibraryIds,
    metadataFilter,
    setMetadataFilter,
  })

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const nextValue = e.target.value
    setValue(nextValue)
    const cursor = e.target.selectionStart ?? nextValue.length
    actions.track(nextValue, cursor)
    trackMention(nextValue, cursor, scopeLocked)
  }

  const handleSend = (text: string = value) => {
    const trimmed = text.trim()
    if (
      sendLocked ||
      !trimmed ||
      trimmed.length > QUESTION_MAX_LENGTH ||
      actions.isInserting ||
      attachmentsPending
    )
      return false
    // Only a mark its source sends as the prompt reaches the question; any other stays a chip.
    const selected = actions.selected
    const mark =
      selected?.source.sendsMarkAsUsedPrompt === true
        ? { id: selected.mark.id, title: selected.mark.title }
        : undefined
    const attachments = draft.take()
    const chosen = agent ? { id: agent.id, name: agent.name } : undefined
    const outcome = chosen
      ? onSend(trimmed, mark, attachments, chosen)
      : attachments.length > 0
        ? onSend(trimmed, mark, attachments)
        : mark
          ? onSend(trimmed, mark)
          : onSend(trimmed)
    clearAgent()
    setValue('')
    resetMention()
    actions.reset()
    // Sending by button would leave the focus on the button, which is locked from now on.
    inputRef.current?.focus()
    // A refused question comes back without its prompt, before any draft typed since, unless the
    // input is gone; a running dictation keeps it in the draft above the recording.
    void Promise.resolve(outcome).then((result) => {
      const restoreDraft = result?.restoreDraft
      if (!restoreDraft || !mountedRef.current) return
      setValue((current) => withRestoredQuestion(restoreDraft, current))
      draft.restore(attachments)
      if (chosen && result.keepAgent) chooseAgent(chosen)
      result.onRestored?.()
    })
    return true
  }

  const { dictation, dictationError, sendDictation } = useDictatedInput({
    setValue,
    inputRef,
    inputBoxEl,
    send: handleSend,
  })

  const chooseAction = (index: number) => {
    const entry = actions.matches[index]
    if (!entry) return
    void actions.choose(entry, inputRef.current?.selectionStart ?? value.length)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) =>
    handleChatInputKey(e, {
      actions,
      chooseAction,
      mention,
      suggestions,
      highlightedIndex,
      setHighlightedIndex,
      selectSuggestion,
      dismissMention,
      send: handleSend,
    })

  // Drives the Popper itself - it opens for both the suggestion list and the "no match" message.
  const mentionOpen = mention !== null
  // aria-controls names the listbox only while it is rendered; no match renders a plain message.
  const mentionListOpen = mentionOpen && suggestions.length > 0
  const highlightedOptionId =
    highlightedIndex >= 0 ? `${mentionListboxId}-option-${highlightedIndex}` : undefined
  // The '/' listbox is rendered only while it has options and no load error - the same honesty
  // rule as the '@' listbox above.
  const actionListOpen = actions.isOpen && actions.error === null && actions.matches.length > 0
  const listboxControls = actionListOpen
    ? actionListboxId
    : mentionListOpen
      ? mentionListboxId
      : undefined
  const activeDescendant = actionListOpen
    ? actionOptionId(actionListboxId, actions.highlightedIndex)
    : mentionListOpen
      ? highlightedOptionId
      : undefined

  return (
    <Box
      sx={{ flexShrink: 0, p: 2, bgcolor: 'background.default' }}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {knowledgeGap && chatSpaceId && (
        <Box sx={{ maxWidth: CHAT_MAX_WIDTH, mx: 'auto', mb: 1 }}>
          <SpaceKnowledgeNotice spaceId={chatSpaceId} gap={knowledgeGap} role={spaceRole} />
        </Box>
      )}
      <ChatScopeChipBar
        selected={actions.selected}
        onClearSelected={actions.clearSelected}
        agentName={agent?.name ?? null}
        onClearAgent={clearAgent}
        disabled={disabled}
        scope={scope}
        scopeLocked={scopeLocked}
        libraryChips={libraryChips}
        onClearScope={clearScope}
        onSetScopeAll={setScopeAll}
        onRemoveLibrary={removeReferencedLibrary}
        metadataEnabled={metadataEnabled}
        metadataFilter={metadataFilter}
        filterOptions={filterOptions}
        filterScope={filterScope}
        onMetadataFilterChange={setMetadataFilter}
        documentTypeChipLabel={documentTypeChipLabel}
        dateChip={dateChip}
        onRemoveDocumentTypeFilter={removeDocumentTypeFilter}
        onRemoveDateFilter={removeDateFilter}
      />
      <ChatAttachmentDraftChips
        items={draft.items}
        notice={draft.notice}
        onRemove={draft.remove}
        disabled={disabled}
      />

      <Box
        ref={setInputBoxEl}
        {...tourAnchor('chat-input')}
        sx={(theme) => ({
          display: 'flex',
          alignItems: 'flex-end',
          gap: 1,
          maxWidth: CHAT_MAX_WIDTH,
          mx: 'auto',
          bgcolor: 'background.paper',
          border: 1,
          // The design draws the input row with the crisper gray-300 line and a hairline
          // shadow.
          borderColor: theme.palette.mode === 'dark' ? darkRoles.borderStrong : gray[300],
          borderRadius: '10px',
          boxShadow: shadow.hairline,
          px: 1.75,
          py: 1.25,
          // The message field itself is borderless; the row's frame carries its focus - only
          // the field's, a focused button of the row shows its own ring instead.
          '&:has(textarea:focus)': focusFrameStyle(theme.palette.primary.main),
          ...(dragActive && {
            borderStyle: 'dashed',
            borderColor: theme.palette.primary.main,
            bgcolor: alpha(theme.palette.primary.main, 0.06),
          }),
        })}
      >
        {dictation.busy ? (
          <DictationField dictation={dictation} draft={value} />
        ) : (
          <ChatMessageField
            fieldRef={setFieldEl}
            inputRef={inputRef}
            value={value}
            placeholder={inputPlaceholder(answerPending, actions.enabled, compactPlaceholder)}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            disabled={disabled}
            promptsOnOffer={promptsOnOffer}
            listboxControls={listboxControls}
            activeDescendant={activeDescendant}
            invalid={questionTooLong}
            arrivalFocus={focusRequest !== null}
            describedBy={
              [hint ? hintId : null, lengthCounter ? lengthCounterId : null]
                .filter((id) => id !== null)
                .join(' ') || undefined
            }
          />
        )}
        {uploadsEnabled && !dictation.busy && (
          <AttachFilesButton disabled={disabled} onFilesPicked={handleFilesPicked} />
        )}
        <DictationControl dictation={dictation} disabled={disabled} />
        {/* Ends the pending answer; the send button beside it stays locked until it is over. */}
        {answerPending && onCancelAnswer && (
          <IconButton
            onClick={onCancelAnswer}
            aria-label="Antwort abbrechen"
            sx={{
              alignSelf: 'flex-end',
              border: 1,
              borderColor: 'primary.main',
              color: 'primary.main',
              borderRadius: '8px',
              p: 1,
            }}
          >
            <StopIcon sx={{ fontSize: iconSize.md }} />
          </IconButton>
        )}
        <SendButton
          onClick={() => (dictation.status === 'recording' ? void sendDictation() : handleSend())}
          disabled={
            sendLocked ||
            dictation.status === 'processing' ||
            (!value.trim() && dictation.status !== 'recording') ||
            questionTooLong ||
            actions.isInserting ||
            attachmentsPending
          }
        />
      </Box>

      <Popper
        open={mentionOpen}
        anchorEl={inputBoxEl}
        placement="top-start"
        style={{ zIndex: 1300, width: inputBoxEl?.offsetWidth }}
        modifiers={[{ name: 'offset', options: { offset: [0, 8] } }]}
      >
        <ClickAwayListener onClickAway={closeMention}>
          <Paper elevation={4} sx={{ maxHeight: 280, overflowY: 'auto' }}>
            <MentionSuggestionList
              listboxId={mentionListboxId}
              suggestions={suggestions}
              hasAgents={agents.length > 0}
              highlightedIndex={highlightedIndex}
              query={mention?.query ?? ''}
              onHighlight={setHighlightedIndex}
              onSelect={selectSuggestion}
            />
          </Paper>
        </ClickAwayListener>
      </Popper>

      <ChatActionMenu
        open={actions.isOpen}
        anchorEl={inputBoxEl}
        listboxId={actionListboxId}
        actions={actions.matches}
        hasActions={actions.hasOptions}
        texts={actions.texts}
        highlightedIndex={actions.highlightedIndex}
        isLoading={actions.isLoading}
        error={actions.error}
        onRetry={actions.reload}
        onHighlight={actions.setHighlightedIndex}
        onSelect={(entry) => chooseAction(actions.matches.indexOf(entry))}
        onClose={actions.close}
      />
      {actions.pendingForm?.({ onInsert: actions.completeForm, onCancel: actions.cancelForm })}

      <ChatInputFooter
        hint={hint}
        hintId={hintId}
        scopeNotice={scopeNotice}
        showAiNotice={showAiNotice}
        dictationError={dictationError}
        lengthCounter={lengthCounter}
        lengthCounterId={lengthCounterId}
        questionTooLong={questionTooLong}
        questionLength={questionLength}
      />
    </Box>
  )
}
