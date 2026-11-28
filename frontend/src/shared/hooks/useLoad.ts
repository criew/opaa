import { useCallback, useEffect, useState, type DependencyList } from 'react'
import { errorMessage } from '../utils/errorMessage'

export interface LoadState<T> {
  /** The loaded value; `undefined` while none is shown. */
  data: T | undefined
  /** The message of a failed load, `null` after a successful one or while none is shown. */
  error: string | null
  /** `true` while the answer for the current dependencies is outstanding. */
  loading: boolean
  /** Loads again with the same dependencies. */
  reload: () => void
}

export interface LoadOptions {
  /** The error message for a failure that is not an `Error`; empty without one. */
  fallback?: string
  /**
   * Keep the last answer while the next load runs: a failure keeps the last loaded data beside
   * its error, a success clears the error. Without it only the answer for the current
   * dependencies is shown, and a change of dependencies starts again from nothing.
   */
  keepPrevious?: boolean
}

interface Answer<T> {
  key: readonly unknown[]
  data: T | undefined
  error: string | null
}

function sameKey(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((value, index) => Object.is(value, b[index]))
}

/**
 * Runs `load` on mount, whenever one of `deps` changes and on `reload`; `null` loads nothing.
 * `deps` must name everything `load` depends on, including what makes it `null`. Only the answer
 * of the latest run is taken; an earlier one arriving late is dropped.
 */
export function useLoad<T>(
  load: (() => Promise<T>) | null,
  deps: DependencyList,
  options: LoadOptions = {},
): LoadState<T> {
  const { fallback = '', keepPrevious = false } = options
  const [attempt, setAttempt] = useState(0)
  const [answer, setAnswer] = useState<Answer<T> | null>(null)
  const enabled = load !== null
  const key = [...deps, enabled, attempt]

  useEffect(() => {
    if (!load) return
    let cancelled = false
    load().then(
      (data) => {
        if (!cancelled) setAnswer({ key, data, error: null })
      },
      (err: unknown) => {
        if (cancelled) return
        const error = errorMessage(err, fallback)
        setAnswer((prev) => ({ key, data: keepPrevious ? prev?.data : undefined, error }))
      },
    )
    return () => {
      cancelled = true
    }
    // the key names everything the load depends on
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, key)

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  const current = answer !== null && sameKey(answer.key, key)
  if (keepPrevious) {
    return {
      data: answer?.data,
      error: answer?.error ?? null,
      loading: enabled && !current,
      reload,
    }
  }
  if (!current) return { data: undefined, error: null, loading: enabled, reload }
  return { data: answer.data, error: answer.error, loading: false, reload }
}
