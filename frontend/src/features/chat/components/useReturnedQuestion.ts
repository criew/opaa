import type { Dispatch, SetStateAction } from 'react'
import { useEffect, useState } from 'react'
import type { SendOutcome } from './ChatInput'
import { withRestoredQuestion } from './chatInputText'

interface UseReturnedQuestionOptions {
  returnedQuestion: SendOutcome | null
  value: string
  setValue: Dispatch<SetStateAction<string>>
  onHandled?: () => void
}

/**
 * Puts a question refused while another chat was shown back into the input, before the draft.
 * Adjusted during render (not in an effect) so the input already shows the text when it paints;
 * `onRestored` and `onHandled` follow in an effect, once per returned question.
 */
export function useReturnedQuestion({
  returnedQuestion,
  value,
  setValue,
  onHandled,
}: UseReturnedQuestionOptions) {
  const [seenReturned, setSeenReturned] = useState<SendOutcome | null>(null)
  const [returnedTaken, setReturnedTaken] = useState(false)
  if (returnedQuestion !== seenReturned) {
    setSeenReturned(returnedQuestion)
    const taken = !!returnedQuestion?.restoreDraft
    if (taken) setValue(withRestoredQuestion(returnedQuestion.restoreDraft!, value))
    setReturnedTaken(taken)
  }
  useEffect(() => {
    if (!returnedQuestion || returnedQuestion !== seenReturned) return
    if (returnedTaken) returnedQuestion.onRestored?.()
    onHandled?.()
  }, [returnedQuestion, seenReturned, returnedTaken, onHandled])
}
