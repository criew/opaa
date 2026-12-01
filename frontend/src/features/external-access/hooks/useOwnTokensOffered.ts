import { getExternalAccessChannelInfo, listOwnExternalAccessTokens } from '../api/externalAccessApi'
import { useLoad } from '@/shared/hooks/useLoad'
import { useFeatureEnabled } from '@/shared/session/useFeatureEnabled'

/**
 * Whether „Ihre Einstellungen“ offers the access-token area: the feature is on and the channel is
 * open, or the person still holds an active token, which she can only revoke while the channel is
 * closed. `undefined` until known; a failed load counts as offered, so the area shows the error.
 */
export function useOwnTokensOffered(): boolean | undefined {
  const featureEnabled = useFeatureEnabled('externalAccess')
  const { data, error } = useLoad(
    featureEnabled
      ? async () => {
          const info = await getExternalAccessChannelInfo()
          if (info.enabled) return true
          const tokens = await listOwnExternalAccessTokens()
          return tokens.some((token) => token.status === 'ACTIVE')
        }
      : null,
    [featureEnabled],
  )
  if (!featureEnabled) return false
  return error ? true : data
}
