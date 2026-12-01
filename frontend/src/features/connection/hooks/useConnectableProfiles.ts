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

/**
 * The source types with at least one profile the caller may connect an account on here now. A
 * person-only profile counts toward a type's creation only once she has an account on it; with
 * these the wizard still offers the type, and connects the account in its step „Quelle“.
 * `loaded` turns true with the answer; a failed answer counts as none.
 */
export function useConnectableSourceTypes(): {
  types: ReadonlySet<SourceTypeKey>
  loaded: boolean
} {
  const { data, loading } = useLoad(
    () =>
      listMyConnectedAccounts().then(
        (overview) =>
          new Set(
            overview.connectable
              .filter((profile) => connectableHere(profile))
              .map((profile) => profile.sourceType),
          ),
      ),
    [],
  )
  return { types: data ?? NO_TYPES, loaded: !loading }
}

const NO_TYPES: ReadonlySet<SourceTypeKey> = new Set()
