import type { Dispatch, RefObject, SetStateAction } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useChatDictation } from './useChatDictation'
import { withDictatedText } from './dictationText'

interface UseDictatedInputOptions {
  setValue: Dispatch<SetStateAction<string>>
  inputRef: RefObject<HTMLTextAreaElement | null>
  /** The input row; a focus still inside it counts as not having moved on. */
  inputBoxEl: HTMLDivElement | null
  /** Sends the current draft; called once the field is back after a send during a recording. */
  send: () => void
}

/**
 * Dictation fills the input; only the send button sends, during a recording with its final text.
 * A send during a recording runs once the field is back, with the state of that moment - a
 * question that cannot go out then (too long, answer running, upload pending) stays in the field.
 */
export function useDictatedInput({
  setValue,
  inputRef,
  inputBoxEl,
  send,
}: UseDictatedInputOptions) {
  const [dictationError, setDictationError] = useState<string | null>(null)
  const appendDictatedText = useCallback(
    (text: string) => {
      setValue((draft) => withDictatedText(draft, text))
      requestAnimationFrame(() => {
        const input = inputRef.current
        if (!input) return
        input.focus()
        input.setSelectionRange(input.value.length, input.value.length)
      })
    },
    [setValue, inputRef],
  )
  const dictation = useChatDictation({ onText: appendDictatedText, onError: setDictationError })
  const sendAfterDictationRef = useRef(false)
  const sendDictation = async () => {
    const text = await dictation.stop(false)
    if (!text) return
    sendAfterDictationRef.current = true
    setValue((current) => withDictatedText(current, text))
  }
  const wasDictatingRef = useRef(false)
  useEffect(() => {
    const wasDictating = wasDictatingRef.current
    wasDictatingRef.current = dictation.busy
    if (dictation.busy) return
    if (sendAfterDictationRef.current) {
      sendAfterDictationRef.current = false
      send()
    } else if (wasDictating) {
      // Discarded, failed or taken over: the field is back and gets the focus, unless the person
      // has moved on to another part of the page meanwhile.
      const active = document.activeElement
      if (!active || active === document.body || inputBoxEl?.contains(active)) {
        inputRef.current?.focus()
      }
    }
  })
  return { dictation, dictationError, sendDictation }
}
