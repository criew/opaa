import { useRef, useState } from 'react'
import type { FormEvent, RefObject } from 'react'
import { useErrorFocus } from '@/shared/hooks/useErrorFocus'
import { FieldValidationError } from '@/shared/session/authApi'
import {
  fieldErrorMessages,
  SELF_SERVICE_DISABLED_MESSAGE,
  SELF_SERVICE_UNREACHABLE_MESSAGE,
  tooManyRequestsMessage,
} from '@/shared/session/authMessages'
import { FlowUnavailableError, LinkInvalidError, RateLimitedError } from '../api/selfServiceApi'

interface Options {
  /** Shown for a FlowUnavailableError; the "switched off" message unless given. */
  flowUnavailableMessage?: string
  /** Handles a LinkInvalidError; without it the error reads as an unreachable backend. */
  onLinkInvalid?: () => void
}

/**
 * Submit state of a self-service form: one request at a time, a refusal mapped onto the fields in
 * `fields` (in focus order) or onto the message above the form, and the focus moved to the first.
 */
export function useSelfServiceSubmit<F extends string>(
  fields: readonly F[],
  refs: Record<F, RefObject<HTMLInputElement | null>>,
  minLength: number,
  { flowUnavailableMessage = SELF_SERVICE_DISABLED_MESSAGE, onLinkInvalid }: Options = {},
) {
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const alertRef = useRef<HTMLDivElement>(null)
  const focusFirstError = useErrorFocus(fields, refs, alertRef)

  function failWith(errors: Record<string, string>, message: string | null) {
    setFieldErrors(errors)
    setFormError(message)
    focusFirstError(errors)
  }

  /**
   * Sends `action` unless a request is in flight. `refused` stops the submission before anything
   * is sent and shows these field errors instead.
   */
  async function submit(
    event: FormEvent,
    action: () => Promise<void>,
    refused?: Record<string, string>,
  ) {
    event.preventDefault()
    if (busy) return
    if (refused) {
      failWith(refused, null)
      return
    }
    setBusy(true)
    setFieldErrors({})
    setFormError(null)
    try {
      await action()
    } catch (err) {
      if (onLinkInvalid && err instanceof LinkInvalidError) {
        onLinkInvalid()
      } else if (err instanceof FieldValidationError && err.fieldErrors.length > 0) {
        const { byField, unassigned } = fieldErrorMessages(err.fieldErrors, minLength, fields)
        failWith(byField, unassigned.length > 0 ? unassigned.join(' ') : null)
      } else if (err instanceof FieldValidationError) {
        failWith({}, err.message)
      } else if (err instanceof RateLimitedError) {
        failWith({}, tooManyRequestsMessage(err.retryAfterSeconds))
      } else if (err instanceof FlowUnavailableError) {
        failWith({}, flowUnavailableMessage)
      } else {
        failWith({}, SELF_SERVICE_UNREACHABLE_MESSAGE)
      }
    } finally {
      setBusy(false)
    }
  }

  return { fieldErrors, formError, busy, alertRef, submit }
}
