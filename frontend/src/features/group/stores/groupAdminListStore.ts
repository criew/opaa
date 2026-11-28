import { create } from 'zustand'
import type {
  GroupEffectsResponse,
  GroupKind,
  GroupListResponse,
  GroupOrigin,
  GroupState,
} from '@/shared/api/types'
import { GROUP_PAGE_SIZE, listGroupPage, type GroupSortField } from '../api/groupAdminApi'
import { getGroupEffects } from '@/features/succession'
import { currentSessionEpoch, isStaleSessionEpoch } from '@/shared/session/sessionEpoch'
import { registerSessionStore } from '@/shared/session/resettableStores'

/** The filters of the group list; `providerId` implies origin PROVIDER. */
export interface GroupFilters {
  query: string
  origin: GroupOrigin | null
  providerId: string | null
  kind: GroupKind | null
  state: GroupState | null
  sort: GroupSortField
  direction: 'asc' | 'desc'
  page: number
}

export const INITIAL_GROUP_FILTERS: GroupFilters = {
  query: '',
  origin: null,
  providerId: null,
  kind: null,
  state: null,
  sort: 'name',
  direction: 'asc',
  page: 0,
}

/** Whether a search or filter narrows the list; sort and page do not. */
export function narrowsGroups(filters: GroupFilters): boolean {
  const { query, origin, providerId, kind, state } = INITIAL_GROUP_FILTERS
  return (
    filters.query.trim() !== query ||
    filters.origin !== origin ||
    filters.providerId !== providerId ||
    filters.kind !== kind ||
    filters.state !== state
  )
}

interface GroupAdminListState {
  groups: GroupListResponse[]
  /** The groups the current filters leave. */
  total: number
  /** All groups without any filter, for „12 von 40“; null while unknown. */
  overallTotal: number | null
  /** The last count request failed; `overallTotal` then repeats the filtered total. */
  countFailed: boolean
  size: number
  filters: GroupFilters
  /** „Wo wirkt diese Gruppe" for the rows of the current page only. */
  effects: Record<string, GroupEffectsResponse>
  isLoading: boolean
  error: string | null

  reset: () => void
  /** Loads the page the current {@link GroupFilters} describe, then its effects. */
  loadGroups: (options?: { keepCount?: boolean }) => Promise<void>
  /** Merges `patch` into the filters and reloads; every change but a page jump resets to page 1. */
  setFilters: (patch: Partial<GroupFilters>) => Promise<void>
}

const emptyState = {
  groups: [] as GroupListResponse[],
  total: 0,
  overallTotal: null as number | null,
  countFailed: false,
  size: GROUP_PAGE_SIZE,
  filters: INITIAL_GROUP_FILTERS,
  effects: {} as Record<string, GroupEffectsResponse>,
  isLoading: false,
  error: null as string | null,
}

/** Monotone counter over `loadGroups` calls: only the latest query's answer is adopted. */
let requestSequence = 0

function messageOf(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

/**
 * The group list of the administration, searched, filtered, sorted and paged on the server. Acts
 * on a single group stay in `useGroupStore`; afterwards the page reloads here, because an act can
 * move a group out of the current filter.
 */
export const useGroupAdminListStore = create<GroupAdminListState>((set, get) => ({
  ...emptyState,

  reset: () => {
    requestSequence += 1
    set({ ...emptyState })
  },

  loadGroups: async (options) => {
    const sessionEpoch = currentSessionEpoch()
    requestSequence += 1
    const requestId = requestSequence
    const isStale = () => isStaleSessionEpoch(sessionEpoch) || requestId !== requestSequence
    const { query, ...rest } = get().filters
    set({ isLoading: true, error: null })
    let groupIds: string[]
    // The unfiltered total is reused on a filter change and counted again on every other load;
    // a failed count falls back to the filtered total.
    const known = options?.keepCount && !get().countFailed ? get().overallTotal : null
    const overall = !narrowsGroups(get().filters)
      ? null
      : known !== null
        ? Promise.resolve(known)
        : listGroupPage({ size: 1 }).then(
            (all) => all.total,
            () => null,
          )
    try {
      const result = await listGroupPage({ query: query.trim(), ...rest })
      const counted = overall === null ? result.total : await overall
      if (isStale()) return
      set({
        groups: result.items,
        total: result.total,
        overallTotal: counted ?? result.total,
        countFailed: counted === null,
        size: result.size,
        isLoading: false,
      })
      groupIds = result.items.map((group) => group.id)
    } catch (err) {
      if (isStale()) return
      set({ error: messageOf(err, 'Die Gruppen konnten nicht geladen werden'), isLoading: false })
      return
    }
    // A failed effects read leaves the column empty, not the list.
    try {
      const effects = groupIds.length === 0 ? [] : await getGroupEffects({ groupIds })
      if (isStale()) return
      set({ effects: Object.fromEntries(effects.map((entry) => [entry.groupId, entry])) })
    } catch {
      if (!isStale()) set({ effects: {} })
    }
  },

  setFilters: async (patch) => {
    set({ filters: { ...get().filters, ...patch, page: patch.page ?? 0 } })
    await get().loadGroups({ keepCount: true })
  },
}))

registerSessionStore(useGroupAdminListStore)
