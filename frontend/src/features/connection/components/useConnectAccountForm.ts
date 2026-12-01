import { useState } from 'react'
import type { ConnectedAccount, PersonalSecretForm } from '@/shared/api/types'
import { ConnectAccountError, connectMyAccount } from '../api/connectedAccountApi'
import { connectErrorMessage, needsUsername } from './connectedAccountLabels'

export interface ConnectTarget {
  profileId: string
  name: string
  secretForm: PersonalSecretForm
  /** The account name the caller entered last time, for a reconnection. */
  accountLabel?: string | null
  /** An existing connection is renewed rather than created. */
  reconnect: boolean
}

export interface ConnectAccountForm {
  target: ConnectTarget
  withUsername: boolean
  username: string
  setUsername: (value: string) => void
  secret: string
  setSecret: (value: string) => void
  busy: boolean
  error: string | null
  usernameMissing: boolean
  secretMissing: boolean
  attempted: boolean
  submit: () => Promise<void>
}

/**
 * The state of entering the caller's own secret for one profile. The secret lives only while the
 * form is mounted and is cleared after every attempt.
 */
export function useConnectAccountForm(
  target: ConnectTarget,
  onConnected: (account: ConnectedAccount) => void,
): ConnectAccountForm {
  const withUsername = needsUsername(target.secretForm)
  const [username, setUsername] = useState(target.accountLabel ?? '')
  const [secret, setSecret] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Set by a submit with missing input; the fields then say what is missing.
  const [attempted, setAttempted] = useState(false)

  const usernameMissing = withUsername && username.trim() === ''
  const secretMissing = secret === ''

  async function submit() {
    if (busy) return
    if (usernameMissing || secretMissing) {
      setAttempted(true)
      return
    }
    setAttempted(false)
    setBusy(true)
    setError(null)
    const value = secret
    setSecret('')
    try {
      const account = await connectMyAccount(target.profileId, {
        username: withUsername ? username.trim() : null,
        secret: value,
      })
      onConnected(account)
    } catch (err: unknown) {
      setError(
        err instanceof ConnectAccountError
          ? connectErrorMessage(err.status, err.code, err.message)
          : connectErrorMessage(null, null, ''),
      )
    } finally {
      setBusy(false)
    }
  }

  return {
    target,
    withUsername,
    username,
    setUsername,
    secret,
    setSecret,
    busy,
    error,
    usernameMissing,
    secretMissing,
    attempted,
    submit,
  }
}
