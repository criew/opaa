import { useEffect, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router'

/**
 * Reads the raw token of a mail link once and removes it from the address bar (ADR-0033, E. 9: no
 * raw token in any log or referrer); a reload then reads as an invalid link. Call it before any
 * effect that uses the token: the URL is cleaned synchronously, before the first request.
 */
export function useLinkToken(): string {
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  // The initializer runs once; every later render sees the value from before the URL was cleaned.
  const [token] = useState(() => searchParams.get('token') ?? '')

  useEffect(() => {
    if (!searchParams.has('token')) return
    const remaining = new URLSearchParams(searchParams)
    remaining.delete('token')
    // Keeps the router state (e.g. a redirect target) while cleaning the URL.
    setSearchParams(remaining, { replace: true, state: location.state })
  }, [searchParams, setSearchParams, location.state])

  return token
}
