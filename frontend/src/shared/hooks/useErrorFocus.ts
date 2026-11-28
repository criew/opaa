import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

type FieldRefs = Record<string, RefObject<HTMLInputElement | null>>

interface PendingFocus {
  fields: readonly string[]
  refs: FieldRefs
  errors: Record<string, string>
  fallback: RefObject<HTMLElement | null> | undefined
}

/**
 * Moves focus to the first refused field, or to the message above the form when none is named
 * (accessibility.md 2.7). Effect-driven: fields are disabled in flight and only re-enabled after
 * the commit.
 */
export function useErrorFocus(
  fields: readonly string[],
  refs: FieldRefs,
  fallbackRef?: RefObject<HTMLElement | null>,
): (errors: Record<string, string>) => void {
  const pending = useRef<PendingFocus | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const job = pending.current
    if (!job) return
    pending.current = null
    const first = job.fields.find((field) => job.errors[field])
    if (first) job.refs[first]?.current?.focus()
    else job.fallback?.current?.focus()
  }, [attempt])

  return (errors: Record<string, string>) => {
    pending.current = { fields, refs, errors, fallback: fallbackRef }
    setAttempt((count) => count + 1)
  }
}
