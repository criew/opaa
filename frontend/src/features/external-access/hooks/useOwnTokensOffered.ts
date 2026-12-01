import {
  listEligibleExternalAccessLibraries,
  listOwnExternalAccessTokens,
} from '../api/externalAccessApi'
import { useLoad } from '@/shared/hooks/useLoad'
import { useFeatureEnabled } from '@/shared/session/useFeatureEnabled'

/**
 * Whether „Ihre Einstellungen“ offers the access-token area: the feature is on and the person can
 * name a library in a new token (none while the channel is closed), or she still holds an active
 * token to revoke. `undefined` until known; a failed load counts as offered, so the area shows the
 * error.
 */
export function useOwnTokensOffered(): boolean | undefined {
  const featureEnabled = useFeatureEnabled('externalAccess')
  const { data, error } = useLoad(
    featureEnabled
      ? async () => {
          const eligible = await listEligibleExternalAccessLibraries()
          if (eligible.length > 0) return true
          const tokens = await listOwnExternalAccessTokens()
          return tokens.some((token) => token.status === 'ACTIVE')
        }
      : null,
    [featureEnabled],
  )
  if (!featureEnabled) return false
  return error ? true : data
}
