import { useEffect } from 'react'
import MenuItem from '@mui/material/MenuItem'
import { FilterBar, FilterSearch, FilterSelect } from '@/shared/ui/list/FilterBar'
import type { GroupState } from '@/shared/api/types'
import { useOidcProviderStore } from '@/features/identity-provider'
import { useGroupAdminListStore, type GroupFilters } from '../stores/groupAdminListStore'
import { GROUP_STATES, GROUP_STATE_LABEL } from './groupListLabels'

const PROVIDER_OPTION_PREFIX = 'provider:'

/** The one select value of the origin filter, folded from the two store fields. */
function originValue(filters: GroupFilters): string {
  if (filters.providerId) return `${PROVIDER_OPTION_PREFIX}${filters.providerId}`
  return filters.origin ?? 'ALL'
}

function originPatch(value: string): Partial<GroupFilters> {
  if (value.startsWith(PROVIDER_OPTION_PREFIX)) {
    return { origin: 'PROVIDER', providerId: value.slice(PROVIDER_OPTION_PREFIX.length) }
  }
  if (value === 'INTERNAL' || value === 'PROVIDER') return { origin: value, providerId: null }
  return { origin: null, providerId: null }
}

/**
 * Search and filters of the group list, built like those of the account list: the search field
 * debounced, next to it origin (all, internal, all providers or a single provider) and
 * state. The primary action is in the head of the area above, so that this row only carries
 * filters.
 */
export default function GroupFilterBar() {
  const filters = useGroupAdminListStore((s) => s.filters)
  const setFilters = useGroupAdminListStore((s) => s.setFilters)
  const providers = useOidcProviderStore((s) => s.providers)
  const loadProviders = useOidcProviderStore((s) => s.loadProviders)

  useEffect(() => {
    void loadProviders()
  }, [loadProviders])

  function update(patch: Partial<GroupFilters>) {
    void setFilters(patch)
  }

  // The LOCAL row is the switch of the local account management and owns no groups.
  const providerOptions = providers.filter((provider) => provider.providerType !== 'LOCAL')

  return (
    <FilterBar>
      <FilterSearch
        query={filters.query}
        onCommit={(query) => update({ query })}
        placeholder="Name, Beschreibung oder Pfad suchen …"
        label="Gruppen suchen"
      />
      <FilterSelect
        label="Herkunft"
        value={originValue(filters)}
        onChange={(value) => update(originPatch(value))}
      >
        <MenuItem value="ALL">Alle Gruppen</MenuItem>
        <MenuItem value="INTERNAL">Intern</MenuItem>
        <MenuItem value="PROVIDER">Alle Identitätsanbieter</MenuItem>
        {providerOptions.map((provider) => (
          <MenuItem key={provider.id} value={`${PROVIDER_OPTION_PREFIX}${provider.id}`}>
            {provider.displayName}
            {provider.enabled ? '' : ' (deaktiviert)'}
          </MenuItem>
        ))}
      </FilterSelect>
      <FilterSelect
        label="Zustand"
        value={filters.state ?? 'ALL'}
        onChange={(value) => update({ state: value === 'ALL' ? null : (value as GroupState) })}
      >
        <MenuItem value="ALL">Alle Zustände</MenuItem>
        {GROUP_STATES.map((state) => (
          <MenuItem key={state} value={state}>
            {GROUP_STATE_LABEL[state]}
          </MenuItem>
        ))}
      </FilterSelect>
    </FilterBar>
  )
}
