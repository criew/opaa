import { useEffect } from 'react'
import MenuItem from '@mui/material/MenuItem'
import { FilterBar, FilterSearch, FilterSelect } from '@/shared/ui/list/FilterBar'
import type { LocalAccountState, SystemRole } from '@/shared/api/types'
import { useOidcProviderStore } from '@/features/identity-provider'
import {
  useUserAdminStore,
  type AccountFilters,
  type LocalUserReviewFilter,
} from '../stores/userAdminStore'
import {
  LOCAL_ACCOUNT_STATE_LABEL,
  LOCAL_ACCOUNT_STATES,
  SYSTEM_ROLES,
  SYSTEM_ROLE_LABEL,
} from './localUserLabels'

const REVIEW_OPTIONS: Array<{ value: LocalUserReviewFilter; label: string }> = [
  { value: 'ALL', label: 'Alle Auflagen' },
  { value: 'WITHOUT_EXPIRY', label: 'Ohne Ablaufdatum' },
  { value: 'INACTIVE', label: 'Länger als 90 Tage nicht genutzt' },
]

const PROVIDER_OPTION_PREFIX = 'provider:'

/** The one select value of the origin filter, folded from the two store fields. */
function originValue(filters: AccountFilters): string {
  if (filters.providerId) return `${PROVIDER_OPTION_PREFIX}${filters.providerId}`
  return filters.providerType ?? 'ALL'
}

function originPatch(value: string): Partial<AccountFilters> {
  if (value.startsWith(PROVIDER_OPTION_PREFIX)) {
    return { providerType: 'OIDC', providerId: value.slice(PROVIDER_OPTION_PREFIX.length) }
  }
  if (value === 'LOCAL' || value === 'OIDC') return { providerType: value, providerId: null }
  return { providerType: null, providerId: null }
}

/**
 * Search and filters of the account list; the primary action is in the head of the
 * area above, so that this row only carries filters. The origin chooses
 * between all, local and provider accounts or a single provider; the three review filters
 * of the requirement from ADR-0033 - „Zustand: Eingeladen", „ohne Ablaufdatum", „länger als 90
 * Tage nicht genutzt" - describe local accounts and narrow the list to them. There is no
 * sorting by activity, it is only a class.
 */
export default function AccountFilterBar() {
  const filters = useUserAdminStore((s) => s.filters)
  const setFilters = useUserAdminStore((s) => s.setFilters)
  const providers = useOidcProviderStore((s) => s.providers)
  const loadProviders = useOidcProviderStore((s) => s.loadProviders)

  useEffect(() => {
    void loadProviders()
  }, [loadProviders])

  function update(patch: Partial<AccountFilters>) {
    void setFilters(patch)
  }

  // The LOCAL row is the switch of the local account management, not a provider to pick here.
  const providerOptions = providers.filter((provider) => provider.providerType !== 'LOCAL')

  return (
    <FilterBar>
      {/* The store's query is also set from elsewhere: the filter jump of the requirements hint. */}
      <FilterSearch
        query={filters.query}
        onCommit={(query) => update({ query })}
        placeholder="Name oder E-Mail-Adresse suchen …"
        label="Konten suchen"
      />
      <FilterSelect
        label="Herkunft"
        value={originValue(filters)}
        onChange={(value) => update(originPatch(value))}
      >
        <MenuItem value="ALL">Alle Konten</MenuItem>
        <MenuItem value="LOCAL">Lokal</MenuItem>
        <MenuItem value="OIDC">Alle Anbieter</MenuItem>
        {providerOptions.map((provider) => (
          <MenuItem key={provider.id} value={`${PROVIDER_OPTION_PREFIX}${provider.id}`}>
            {provider.displayName}
            {provider.enabled ? '' : ' (deaktiviert)'}
          </MenuItem>
        ))}
      </FilterSelect>
      <FilterSelect
        label="Zustand"
        value={filters.status ?? 'ALL'}
        onChange={(value) =>
          update({ status: value === 'ALL' ? null : (value as LocalAccountState) })
        }
      >
        <MenuItem value="ALL">Alle Zustände</MenuItem>
        {LOCAL_ACCOUNT_STATES.map((state) => (
          <MenuItem key={state} value={state}>
            {LOCAL_ACCOUNT_STATE_LABEL[state]}
          </MenuItem>
        ))}
      </FilterSelect>
      <FilterSelect
        label="Rolle"
        value={filters.role ?? 'ALL'}
        onChange={(value) => update({ role: value === 'ALL' ? null : (value as SystemRole) })}
      >
        <MenuItem value="ALL">Alle Rollen</MenuItem>
        {SYSTEM_ROLES.map((role) => (
          <MenuItem key={role} value={role}>
            {SYSTEM_ROLE_LABEL[role]}
          </MenuItem>
        ))}
      </FilterSelect>
      <FilterSelect
        label="Auflage"
        sx={{ minWidth: 180, flex: '0 1 220px' }}
        value={filters.review}
        onChange={(value) => update({ review: value as LocalUserReviewFilter })}
      >
        {REVIEW_OPTIONS.map((option) => (
          <MenuItem key={option.value} value={option.value}>
            {option.label}
          </MenuItem>
        ))}
      </FilterSelect>
    </FilterBar>
  )
}
