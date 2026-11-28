import { useEffect, useRef, useState } from 'react'
import { searchSelectableGroups } from '../api/groupLookupApi'
import type { SelectableGroupResponse } from '@/shared/api/types'
import { errorMessage } from '@/shared/utils/errorMessage'

const SEARCH_DEBOUNCE_MS = 300
// Must match the lower bound of GroupService#searchSelectableGroups; shorter input is not sent.
const MIN_QUERY_LENGTH = 2

interface UseGroupSearchResult {
  query: string
  setQuery: (value: string) => void
  groups: SelectableGroupResponse[]
  isLoading: boolean
  error: string | null
}

/**
 * The server-side group search of the subject picker, with the mechanics of
 * {@link useUserSearch}. Only the service decides which groups appear; nothing is filtered here.
 */
export function useGroupSearch(): UseGroupSearchResult {
  const [query, setQueryState] = useState('')
  const [groups, setGroups] = useState<SelectableGroupResponse[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined)
  const requestIdRef = useRef(0)
  // After unmounting a late response sets no state.
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  function setQuery(value: string) {
    setQueryState(value)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    const trimmed = value.trim()
    if (trimmed.length < MIN_QUERY_LENGTH) {
      requestIdRef.current += 1
      setGroups([])
      setIsLoading(false)
      setError(null)
      return
    }
    setIsLoading(true)
    setError(null)
    const requestId = ++requestIdRef.current
    debounceRef.current = setTimeout(() => {
      void searchSelectableGroups(trimmed)
        .then((result) => {
          if (!mountedRef.current || requestIdRef.current !== requestId) return
          setGroups(result)
          setIsLoading(false)
        })
        .catch((err) => {
          if (!mountedRef.current || requestIdRef.current !== requestId) return
          setGroups([])
          setIsLoading(false)
          setError(errorMessage(err, 'Die Gruppensuche ist fehlgeschlagen.'))
        })
    }, SEARCH_DEBOUNCE_MS)
  }

  return { query, setQuery, groups, isLoading, error }
}

export const GROUP_SEARCH_MIN_QUERY_LENGTH = MIN_QUERY_LENGTH
