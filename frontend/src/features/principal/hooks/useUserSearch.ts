import { useEffect, useRef, useState } from 'react'
import { getUserSummaries } from '../api/userApi'
import type { UserSummary } from '@/shared/api/types'
import { errorMessage } from '@/shared/utils/errorMessage'

const SEARCH_DEBOUNCE_MS = 300
// Must match the minimum of UserService#searchInOrganization; shorter queries are not sent.
const MIN_QUERY_LENGTH = 2

interface UseUserSearchResult {
  query: string
  setQuery: (value: string) => void
  users: UserSummary[]
  isLoading: boolean
  error: string | null
}

/**
 * Debounced, server-side user search for `UserPicker` and `SubjectPicker`; requests start only
 * from `MIN_QUERY_LENGTH` characters. `isLoading` and `error` are separate: only a rejected
 * request sets `error`. `setQuery` is called from the input event and starts the debounce itself.
 */
export function useUserSearch(): UseUserSearchResult {
  const [query, setQueryState] = useState('')
  const [users, setUsers] = useState<UserSummary[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined)
  // Only the latest request may write its result; a slower earlier answer is dropped.
  const requestIdRef = useRef(0)

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  function setQuery(value: string) {
    setQueryState(value)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    const trimmed = value.trim()
    if (trimmed.length < MIN_QUERY_LENGTH) {
      requestIdRef.current += 1
      setUsers([])
      setIsLoading(false)
      setError(null)
      return
    }
    setIsLoading(true)
    setError(null)
    const requestId = ++requestIdRef.current
    debounceRef.current = setTimeout(() => {
      void getUserSummaries(trimmed)
        .then((result) => {
          if (requestIdRef.current !== requestId) return
          setUsers(result)
          setIsLoading(false)
        })
        .catch((err) => {
          if (requestIdRef.current !== requestId) return
          setUsers([])
          setIsLoading(false)
          setError(errorMessage(err, 'Die Nutzersuche ist fehlgeschlagen.'))
        })
    }, SEARCH_DEBOUNCE_MS)
  }

  return { query, setQuery, users, isLoading, error }
}
