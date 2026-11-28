import { useEffect, useRef, useState } from 'react'

/**
 * The error of one required wizard field (guidelines 5.15): `check` reports and focuses a missing
 * answer, `fail` sets an external error (focus follows once the field mounts). Clears on a passing
 * check or `clear`.
 */
export function useFieldError<T extends HTMLElement = HTMLInputElement>(message: string) {
  const ref = useRef<T>(null)
  const focusPending = useRef(false)
  const [error, setError] = useState<string | null>(null)

  // Runs after the wizard's own effects, so it wins over the step title's focus on a step change.
  useEffect(() => {
    if (focusPending.current && ref.current) {
      focusPending.current = false
      ref.current.focus()
    }
  })

  function fail(reason: string = message) {
    setError(reason)
    // a field on screen takes the focus now (of several failing checks, the last call wins);
    // one that mounts only with the next step takes it once it is there
    if (ref.current) ref.current.focus()
    else focusPending.current = true
  }

  return {
    ref,
    error,
    check(present: boolean): boolean {
      if (present) {
        setError(null)
        return true
      }
      fail()
      return false
    },
    fail,
    clear: () => setError(null),
  }
}
