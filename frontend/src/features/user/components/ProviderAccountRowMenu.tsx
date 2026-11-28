import type { AccountResponse } from '@/shared/api/types'
import RowMenu from '@/shared/ui/RowMenu'
import { providerLifecycleHint, roleManagedByProviderText } from './accountLabels'
import {
  ERASE_LABEL,
  ERASE_PROVIDER_ACTIVE_TOOLTIP,
  ERASE_SYSTEM_ROLE_TOOLTIP,
  useAccountErasure,
} from './useAccountErasure'

interface ProviderAccountRowMenuProps {
  account: AccountResponse
  onChangeRole: (account: AccountResponse) => void
}

/**
 * The row menu of a provider account: the role (ADR-0033, Entscheidung 11) and the removal of the
 * personal reference, plus what happens at the provider, as OPAA cannot lock or time-limit these
 * accounts. Removal needs the directory to lock it or its provider to be gone, otherwise 409.
 */
export default function ProviderAccountRowMenu({
  account,
  onChangeRole,
}: ProviderAccountRowMenuProps) {
  const name = account.displayName ?? account.email ?? account.id
  const erasure = useAccountErasure()
  const roleHeld = account.systemRole !== 'USER'
  const deactivated = account.directoryLocked === true || !account.provider
  const eraseDisabledReason = roleHeld
    ? ERASE_SYSTEM_ROLE_TOOLTIP
    : !deactivated
      ? ERASE_PROVIDER_ACTIVE_TOOLTIP
      : null
  return (
    <>
      <RowMenu
        name={name}
        disabled={erasure.busy}
        items={[
          {
            label: 'Rolle ändern …',
            onClick: () => onChangeRole(account),
            disabled: account.roleManagedByProvider,
            disabledReason: roleManagedByProviderText(account),
          },
          {
            label: 'Anbieter verwalten',
            to: '/admin/identity-providers',
          },
          {
            label: ERASE_LABEL,
            onClick: () => void erasure.erase(account.id, name),
            danger: true,
            disabled: eraseDisabledReason !== null,
            disabledReason: eraseDisabledReason ?? undefined,
          },
        ]}
        note={providerLifecycleHint(account)}
      />
      {erasure.dialog}
    </>
  )
}
