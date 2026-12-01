import { listMyConnectedAccounts } from '../api/connectedAccountApi'
import { useLoad } from '@/shared/hooks/useLoad'

/**
 * Whether „Ihre Einstellungen“ offers the connected accounts: the person has a connection or a
 * profile released to her to connect. `undefined` until known; a failed load counts as offered, so
 * the area shows the error.
 */
export function useConnectedAccountsOffered(): boolean | undefined {
  const { data, error } = useLoad(
    () =>
      listMyConnectedAccounts().then(
        (overview) => overview.accounts.length > 0 || overview.connectable.length > 0,
      ),
    [],
  )
  return error ? true : data
}
