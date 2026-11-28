import { create } from 'zustand'
import type { GroupListResponse, GroupMemberResponse, GroupResponse } from '@/shared/api/types'
import {
  addGroupMember,
  appointGroupSteward,
  createGroup,
  deleteGroup,
  dismissGroupSteward,
  getGroup,
  getGroups,
  getMyStewardedGroups,
  listGroupMembers,
  removeGroupMember,
  setGroupDeactivation,
  setGroupProtection,
  setGroupRelease,
  updateGroup,
} from '../api/groupApi'
import type { GroupCreationOptions } from '../api/groupApi'
import { currentSessionEpoch, isStaleSessionEpoch } from '@/shared/session/sessionEpoch'
import { registerSessionStore } from '@/shared/session/resettableStores'
import { errorMessage } from '@/shared/utils/errorMessage'

/**
 * Where the list comes from: all groups, the own responsibilities, or none while no page shows
 * this list. Set when loading, so every reload after a change fetches the same list.
 */
export type GroupListSource = 'ADMIN' | 'STEWARDED' | 'NONE'

interface GroupState {
  groups: GroupListResponse[]
  groupDetails: Record<string, GroupResponse>
  /**
   * Member lists retrieved explicitly via {@link loadGroupMembers}; nothing else fills or renews
   * them, as every retrieval by the system administration is an audit event.
   */
  memberLists: Record<string, GroupMemberResponse[]>
  source: GroupListSource
  isLoading: boolean
  error: string | null
  reset: () => void
  loadGroups: (source?: GroupListSource) => Promise<void>
  loadGroupDetails: (groupId: string) => Promise<void>
  loadGroupMembers: (groupId: string) => Promise<void>
  createNewGroup: (
    name: string,
    description: string,
    options?: GroupCreationOptions,
  ) => Promise<void>
  renameGroup: (groupId: string, name: string, description: string) => Promise<void>
  deleteExistingGroup: (groupId: string) => Promise<void>
  addMember: (groupId: string, userId: string) => Promise<void>
  removeMember: (groupId: string, userId: string) => Promise<void>
  appointSteward: (groupId: string, userId: string) => Promise<void>
  dismissSteward: (groupId: string, userId: string) => Promise<void>
  changeRelease: (groupId: string, releasedForUse: boolean) => Promise<void>
  changeProtection: (groupId: string, protectedGroup: boolean) => Promise<void>
  changeDeactivation: (groupId: string, deactivated: boolean) => Promise<void>
}

function sortGroups(list: GroupListResponse[]): GroupListResponse[] {
  return [...list].sort((a, b) => a.name.localeCompare(b.name))
}

export const useGroupStore = create<GroupState>((set, get) => ({
  groups: [],
  groupDetails: {},
  memberLists: {},
  source: 'NONE',
  isLoading: false,
  error: null,

  reset: () =>
    set({
      groups: [],
      groupDetails: {},
      memberLists: {},
      source: 'NONE',
      isLoading: false,
      error: null,
    }),

  loadGroups: async (source) => {
    const nextSource = source ?? get().source
    // Captured before the await: a response arriving after a logout (resetAllStores) is dropped.
    const sessionEpoch = currentSessionEpoch()
    if (nextSource === 'NONE') {
      set({ source: nextSource })
      return
    }
    set({ isLoading: true, error: null, source: nextSource })
    try {
      const loaded = nextSource === 'STEWARDED' ? await getMyStewardedGroups() : await getGroups()
      if (isStaleSessionEpoch(sessionEpoch)) return
      set({ groups: sortGroups(loaded), isLoading: false })
    } catch (err) {
      if (isStaleSessionEpoch(sessionEpoch)) return
      const message = errorMessage(err, 'Gruppen konnten nicht geladen werden')
      set({ error: message, isLoading: false })
    }
  },

  loadGroupDetails: async (groupId: string) => {
    const sessionEpoch = currentSessionEpoch()
    try {
      const group = await getGroup(groupId)
      if (isStaleSessionEpoch(sessionEpoch)) return
      set({ groupDetails: { ...get().groupDetails, [groupId]: group } })
    } catch (err) {
      if (isStaleSessionEpoch(sessionEpoch)) return
      const message = errorMessage(err, 'Gruppendetails konnten nicht geladen werden')
      set({ error: message })
    }
  },

  loadGroupMembers: async (groupId: string) => {
    const sessionEpoch = currentSessionEpoch()
    try {
      const members = await listGroupMembers(groupId)
      if (isStaleSessionEpoch(sessionEpoch)) return
      set({ memberLists: { ...get().memberLists, [groupId]: members } })
    } catch (err) {
      // The caller shows the reason where the list was asked for.
      if (isStaleSessionEpoch(sessionEpoch)) return
      throw err
    }
  },

  createNewGroup: async (name, description, options) => {
    await createGroup(name, description, options)
    await get().loadGroups()
  },

  renameGroup: async (groupId, name, description) => {
    await updateGroup(groupId, name, description)
    await Promise.all([get().loadGroups(), get().loadGroupDetails(groupId)])
  },

  deleteExistingGroup: async (groupId) => {
    const sessionEpoch = currentSessionEpoch()
    await deleteGroup(groupId)
    // This direct set() needs the same epoch guard as loadGroups().
    if (isStaleSessionEpoch(sessionEpoch)) return
    const rest = { ...get().groupDetails }
    delete rest[groupId]
    const lists = { ...get().memberLists }
    delete lists[groupId]
    set({ groupDetails: rest, memberLists: lists })
    await get().loadGroups()
  },

  // A loaded member list is updated from the answer: refetching would be a new audit event.
  addMember: async (groupId, userId) => {
    const sessionEpoch = currentSessionEpoch()
    const member = await addGroupMember(groupId, userId)
    if (isStaleSessionEpoch(sessionEpoch)) return
    const loaded = get().memberLists[groupId]
    if (loaded) set({ memberLists: { ...get().memberLists, [groupId]: [...loaded, member] } })
    await Promise.all([get().loadGroups(), get().loadGroupDetails(groupId)])
  },

  removeMember: async (groupId, userId) => {
    const sessionEpoch = currentSessionEpoch()
    await removeGroupMember(groupId, userId)
    if (isStaleSessionEpoch(sessionEpoch)) return
    const loaded = get().memberLists[groupId]
    if (loaded) {
      set({
        memberLists: {
          ...get().memberLists,
          [groupId]: loaded.filter((member) => member.userId !== userId),
        },
      })
    }
    await Promise.all([get().loadGroups(), get().loadGroupDetails(groupId)])
  },

  appointSteward: async (groupId, userId) => {
    await appointGroupSteward(groupId, userId)
    await Promise.all([get().loadGroups(), get().loadGroupDetails(groupId)])
  },

  /**
   * Discards the detail state instead of reloading it: whoever dismissed themselves may no longer
   * read the group. The card reloads the details itself while it may still see them.
   */
  dismissSteward: async (groupId, userId) => {
    const sessionEpoch = currentSessionEpoch()
    await dismissGroupSteward(groupId, userId)
    if (isStaleSessionEpoch(sessionEpoch)) return
    const rest = { ...get().groupDetails }
    delete rest[groupId]
    set({ groupDetails: rest })
    await get().loadGroups()
  },

  changeRelease: async (groupId, releasedForUse) => {
    await setGroupRelease(groupId, releasedForUse)
    await Promise.all([get().loadGroups(), get().loadGroupDetails(groupId)])
  },

  changeProtection: async (groupId, protectedGroup) => {
    await setGroupProtection(groupId, protectedGroup)
    await Promise.all([get().loadGroups(), get().loadGroupDetails(groupId)])
  },

  changeDeactivation: async (groupId, deactivated) => {
    await setGroupDeactivation(groupId, deactivated)
    await Promise.all([get().loadGroups(), get().loadGroupDetails(groupId)])
  },
}))

registerSessionStore(useGroupStore)

/**
 * The known members of a group: from the details, where the caller sees them anyway,
 * otherwise from an explicitly retrieved list; `undefined` as long as none is available.
 */
export function selectGroupMembers(groupId: string) {
  return (state: GroupState): GroupMemberResponse[] | undefined =>
    state.groupDetails[groupId]?.members ?? state.memberLists[groupId]
}
