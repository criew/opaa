import { create } from 'zustand'
import type {
  AccountResponse,
  LocalAccountState,
  LocalAuthSettingsResponse,
  LocalAuthSettingsUpdateRequest,
  LocalUserCreateRequest,
  LocalUserCreatedResponse,
  LocalUserGeneratedPasswordResponse,
  LocalUserHandoverResponse,
  LocalUserPasswordResetResponse,
  LocalUserResponse,
  LocalUserSummaryResponse,
  LocalUserUpdateRequest,
  ProviderType,
  SystemRole,
  UserInfo,
} from '@/shared/api/types'
import {
  changeUserRole,
  eraseAccount,
  listAccounts,
  type AccountSortField,
} from '../api/accountApi'
import {
  createLocalUser,
  deleteLocalUser,
  generateLocalUserPassword,
  getLocalAuthSettings,
  getLocalUserSummary,
  lockLocalUser,
  requestLocalUserHandover,
  requestLocalUserPasswordReset,
  unlockLocalUser,
  updateLocalAuthSettings,
  updateLocalUser,
  LOCAL_USER_PAGE_SIZE,
} from '../api/localUserApi'
import { currentSessionEpoch, isStaleSessionEpoch } from '@/shared/session/sessionEpoch'
import { registerSessionStore } from '@/shared/session/resettableStores'

/** The one review filter of ADR-0033 that is not a state: „ohne Ablaufdatum" / „inaktiv". */
export type LocalUserReviewFilter = 'ALL' | 'WITHOUT_EXPIRY' | 'INACTIVE'

/**
 * The filters of the account list. `providerType` and `providerId` select the origin;
 * `status` and `review` describe local accounts only and narrow the list to them.
 */
export interface AccountFilters {
  query: string
  providerType: ProviderType | null
  providerId: string | null
  status: LocalAccountState | null
  role: SystemRole | null
  review: LocalUserReviewFilter
  sort: AccountSortField
  direction: 'asc' | 'desc'
  page: number
}

export const INITIAL_ACCOUNT_FILTERS: AccountFilters = {
  query: '',
  providerType: null,
  providerId: null,
  status: null,
  role: null,
  review: 'ALL',
  sort: 'displayName',
  direction: 'asc',
  page: 0,
}

/** Whether a search or filter narrows the list; sort and page do not. */
export function narrowsAccounts(filters: AccountFilters): boolean {
  return (
    filters.query.trim() !== '' ||
    filters.providerType !== INITIAL_ACCOUNT_FILTERS.providerType ||
    filters.providerId !== INITIAL_ACCOUNT_FILTERS.providerId ||
    filters.status !== INITIAL_ACCOUNT_FILTERS.status ||
    filters.role !== INITIAL_ACCOUNT_FILTERS.role ||
    filters.review !== INITIAL_ACCOUNT_FILTERS.review
  )
}

interface UserAdminState {
  accounts: AccountResponse[]
  /** The accounts the current filters leave. */
  total: number
  /** All accounts without any filter, for „12 von 40“; null while unknown. */
  overallTotal: number | null
  /** The last count request failed; `overallTotal` then repeats the filtered total. */
  countFailed: boolean
  size: number
  filters: AccountFilters
  isLoading: boolean
  error: string | null

  summary: LocalUserSummaryResponse | null
  settings: LocalAuthSettingsResponse | null
  isLoadingSettings: boolean
  isSavingSettings: boolean
  settingsError: string | null

  reset: () => void
  /** Loads the page the current {@link AccountFilters} describe. */
  loadAccounts: (options?: { keepCount?: boolean }) => Promise<void>
  /** Merges `patch` into the filters and reloads; every change but a page jump resets to page 1. */
  setFilters: (patch: Partial<AccountFilters>) => Promise<void>
  loadSummary: () => Promise<void>
  loadSettings: () => Promise<void>
  saveSettings: (request: LocalAuthSettingsUpdateRequest) => Promise<LocalAuthSettingsResponse>

  createUser: (request: LocalUserCreateRequest) => Promise<LocalUserCreatedResponse>
  updateUser: (id: string, request: LocalUserUpdateRequest) => Promise<LocalUserResponse>
  lockUser: (id: string, reason?: string | null) => Promise<LocalUserResponse>
  unlockUser: (id: string) => Promise<LocalUserResponse>
  deleteUser: (id: string) => Promise<void>
  /** Removes the personal reference of a deactivated account; it leaves the list. */
  eraseUser: (id: string) => Promise<void>
  resetUserPassword: (id: string) => Promise<LocalUserPasswordResetResponse>
  generateUserPassword: (id: string) => Promise<LocalUserGeneratedPasswordResponse>
  /** Starts a handover; the row keeps its state until the person redeems the link. */
  requestHandover: (
    id: string,
    providerId: string,
    reason: string,
  ) => Promise<LocalUserHandoverResponse>
  /** The role of any account, local or of a provider, over the one role endpoint. */
  changeRole: (id: string, role: SystemRole) => Promise<UserInfo>
  /**
   * Adopts a local mutation's own row and refreshes the review counts; internal to the store.
   * `sessionEpoch` is the epoch the caller captured **before** its request.
   */
  patchRow: (sessionEpoch: number, updated: LocalUserResponse) => Promise<void>
}

const emptyState = {
  accounts: [] as AccountResponse[],
  total: 0,
  overallTotal: null as number | null,
  countFailed: false,
  size: LOCAL_USER_PAGE_SIZE,
  filters: INITIAL_ACCOUNT_FILTERS,
  isLoading: false,
  error: null as string | null,
  summary: null as LocalUserSummaryResponse | null,
  settings: null as LocalAuthSettingsResponse | null,
  isLoadingSettings: false,
  isSavingSettings: false,
  settingsError: null as string | null,
}

function messageOf(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

/** A local mutation's row, folded back into the account row it belongs to. */
function withLocal(account: AccountResponse, local: LocalUserResponse): AccountResponse {
  return {
    ...account,
    email: local.email,
    displayName: local.displayName,
    systemRole: local.systemRole,
    local,
  }
}

/** Monotone counter over `loadAccounts` calls: only the latest query's answer is adopted. */
let listRequestSequence = 0

/**
 * The account administration (ADR-0033 E. 4 and 11): account list, review counts and local sign-in
 * settings. A mutation adopts its returned row *and* reloads the counts, since it can move a row
 * out of the filter; creating and deleting reload the page.
 */
export const useUserAdminStore = create<UserAdminState>((set, get) => ({
  ...emptyState,

  reset: () => {
    listRequestSequence += 1
    set({ ...emptyState })
  },

  loadAccounts: async (options) => {
    const sessionEpoch = currentSessionEpoch()
    listRequestSequence += 1
    const requestId = listRequestSequence
    const isStale = () => isStaleSessionEpoch(sessionEpoch) || requestId !== listRequestSequence
    const { query, providerType, providerId, status, role, review, sort, direction, page } =
      get().filters
    set({ isLoading: true, error: null })
    // The unfiltered total is reused on a filter change and counted again on every other load;
    // a failed count falls back to the filtered total.
    const known = options?.keepCount && !get().countFailed ? get().overallTotal : null
    const overall = !narrowsAccounts(get().filters)
      ? null
      : known !== null
        ? Promise.resolve(known)
        : listAccounts({ size: 1 }).then(
            (all) => all.total,
            () => null,
          )
    try {
      const result = await listAccounts({
        query: query.trim(),
        providerType,
        providerId,
        status,
        role,
        withoutExpiry: review === 'WITHOUT_EXPIRY',
        inactive: review === 'INACTIVE',
        sort,
        direction,
        page,
      })
      const counted = overall === null ? result.total : await overall
      if (isStale()) return
      set({
        accounts: result.items,
        total: result.total,
        overallTotal: counted ?? result.total,
        countFailed: counted === null,
        size: result.size,
        isLoading: false,
      })
    } catch (err) {
      if (isStale()) return
      set({
        error: messageOf(err, 'Die Konten konnten nicht geladen werden'),
        isLoading: false,
      })
    }
  },

  setFilters: async (patch) => {
    set({
      filters: { ...get().filters, ...patch, page: patch.page ?? 0 },
    })
    await get().loadAccounts({ keepCount: true })
  },

  loadSummary: async () => {
    const sessionEpoch = currentSessionEpoch()
    try {
      const summary = await getLocalUserSummary()
      if (isStaleSessionEpoch(sessionEpoch)) return
      set({ summary })
    } catch {
      // A failed count must not replace the table with an error.
      if (isStaleSessionEpoch(sessionEpoch)) return
      set({ summary: null })
    }
  },

  loadSettings: async () => {
    const sessionEpoch = currentSessionEpoch()
    set({ isLoadingSettings: true, settingsError: null })
    try {
      const settings = await getLocalAuthSettings()
      if (isStaleSessionEpoch(sessionEpoch)) return
      set({ settings, isLoadingSettings: false })
    } catch (err) {
      if (isStaleSessionEpoch(sessionEpoch)) return
      set({
        settingsError: messageOf(err, 'Die Einstellungen konnten nicht geladen werden'),
        isLoadingSettings: false,
      })
    }
  },

  /*
   * Mutations check the session epoch, captured **before** the `await`, so an answer arriving
   * after a logout is not written into the emptied store. Errors are rethrown for the caller.
   */
  saveSettings: async (request) => {
    const sessionEpoch = currentSessionEpoch()
    set({ isSavingSettings: true, settingsError: null })
    try {
      const settings = await updateLocalAuthSettings(request)
      if (isStaleSessionEpoch(sessionEpoch)) return settings
      set({ settings, isSavingSettings: false })
      return settings
    } catch (err) {
      if (!isStaleSessionEpoch(sessionEpoch)) set({ isSavingSettings: false })
      throw err
    }
  },

  createUser: async (request) => {
    const sessionEpoch = currentSessionEpoch()
    const created = await createLocalUser(request)
    if (isStaleSessionEpoch(sessionEpoch)) return created
    await Promise.all([get().loadAccounts(), get().loadSummary()])
    return created
  },

  updateUser: async (id, request) => {
    const sessionEpoch = currentSessionEpoch()
    const updated = await updateLocalUser(id, request)
    await get().patchRow(sessionEpoch, updated)
    return updated
  },

  lockUser: async (id, reason) => {
    const sessionEpoch = currentSessionEpoch()
    const updated = await lockLocalUser(id, reason)
    await get().patchRow(sessionEpoch, updated)
    return updated
  },

  unlockUser: async (id) => {
    const sessionEpoch = currentSessionEpoch()
    const updated = await unlockLocalUser(id)
    await get().patchRow(sessionEpoch, updated)
    return updated
  },

  deleteUser: async (id) => {
    const sessionEpoch = currentSessionEpoch()
    await deleteLocalUser(id)
    if (isStaleSessionEpoch(sessionEpoch)) return
    await Promise.all([get().loadAccounts(), get().loadSummary()])
  },

  eraseUser: async (id) => {
    const sessionEpoch = currentSessionEpoch()
    await eraseAccount(id)
    if (isStaleSessionEpoch(sessionEpoch)) return
    await Promise.all([get().loadAccounts(), get().loadSummary()])
  },

  resetUserPassword: async (id) => requestLocalUserPasswordReset(id),

  // Nothing to patch: the account stays as it is until the person redeems.
  requestHandover: async (id, providerId, reason) =>
    requestLocalUserHandover(id, providerId, reason),

  generateUserPassword: async (id) => {
    const sessionEpoch = currentSessionEpoch()
    const result = await generateLocalUserPassword(id)
    // The generated password forces a change at the next sign-in, so the row's marker changes.
    if (!isStaleSessionEpoch(sessionEpoch)) await get().loadAccounts()
    return result
  },

  changeRole: async (id, role) => {
    const sessionEpoch = currentSessionEpoch()
    const info = await changeUserRole(id, role)
    if (isStaleSessionEpoch(sessionEpoch)) return info
    const systemRole = info.systemRole as SystemRole
    set({
      accounts: get().accounts.map((account) =>
        account.id === id
          ? {
              ...account,
              systemRole,
              local: account.local ? { ...account.local, systemRole } : account.local,
            }
          : account,
      ),
    })
    return info
  },

  patchRow: async (sessionEpoch, updated) => {
    if (isStaleSessionEpoch(sessionEpoch)) return
    set({
      accounts: get().accounts.map((account) =>
        account.id === updated.id ? withLocal(account, updated) : account,
      ),
    })
    await get().loadSummary()
  },
}))

registerSessionStore(useUserAdminStore)
