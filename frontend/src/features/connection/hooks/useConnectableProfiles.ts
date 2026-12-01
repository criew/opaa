import type { ConnectableProfile, SourceTypeKey } from '@/shared/api/types'
import { listMyConnectedAccounts } from '../api/connectedAccountApi'
import { useLoad } from '@/shared/hooks/useLoad'

/** Whether the caller can connect an account on the profile here: by a secret or at the provider. */
export function connectableHere(profile: ConnectableProfile): boolean {
  return profile.secretForm != null || profile.authMethod === 'OAUTH'
}

/**
 * The profiles of `sourceType` on which the caller may connect an account of her own now and
 * can do so here; `null` asks for nothing. A failed answer offers none, the choice then holds
 * only what is connected already.
 */
export function useConnectableProfiles(sourceType: SourceTypeKey | null): ConnectableProfile[] {
  const { data } = useLoad(
    sourceType === null
      ? null
      : () =>
          listMyConnectedAccounts().then((overview) =>
            overview.connectable.filter(
              (profile) => profile.sourceType === sourceType && connectableHere(profile),
            ),
          ),
    [sourceType],
  )
  return data ?? EMPTY
}

const EMPTY: ConnectableProfile[] = []
