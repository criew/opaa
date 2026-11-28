import { getMyGroups } from '../api/groupLookupApi'
import type { GroupListResponse } from '@/shared/api/types'
import { useLoad } from '@/shared/hooks/useLoad'

export interface MyGroupsState {
  groups: GroupListResponse[]
  error: string | null
  /** `true` once the answer is in, successful or not. */
  loaded: boolean
}

const NO_GROUPS: GroupListResponse[] = []

/**
 * The caller's own groups, loaded once per mount - the choice of an owning group when an asset is
 * created. Only a member may make a group the owner; the backend checks that again.
 */
export function useMyGroups(): MyGroupsState {
  const { data, error, loading } = useLoad(getMyGroups, [], {
    fallback: 'Gruppen konnten nicht geladen werden',
  })
  return { groups: data ?? NO_GROUPS, error, loaded: !loading }
}
