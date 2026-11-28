import { useState } from 'react'
import type { AssetOwnerType, GroupListResponse } from '@/shared/api/types'
import { useFieldError } from '@/shared/ui/wizard/useFieldError'
import { useMyGroups } from '@/features/principal'
import type { PendingGrant } from './pendingGrants'
import {
  RESPONSIBLE_REQUIRED,
  responsibleDraftOfGroup,
  responsibleRequest,
  type ResponsibleDraft,
} from './responsibility'

/**
 * The answers of the step „Freigaben“ in an asset wizard: owner, pending grants and - where the
 * type has one - the responsible unit, which follows the chosen owner group, else the person's
 * first group, until the person edits it. `initial` seeds the answers once, e.g. from a draft.
 */
export function useAssetSharing(initial?: {
  ownerType?: AssetOwnerType
  selectedGroup?: GroupListResponse | null
  pendingGrants?: PendingGrant[]
}) {
  const myGroups = useMyGroups()
  const [ownerType, setOwnerType] = useState<AssetOwnerType>(initial?.ownerType ?? 'USER')
  const [selectedGroup, setSelectedGroup] = useState<GroupListResponse | null>(
    initial?.selectedGroup ?? null,
  )
  const groupCheck = useFieldError('Gruppe fehlt')
  const [pendingGrants, setPendingGrants] = useState<PendingGrant[]>(initial?.pendingGrants ?? [])
  const [responsible, setResponsible] = useState<ResponsibleDraft | null>(null)
  const responsibleCheck = useFieldError(RESPONSIBLE_REQUIRED)
  const prefill = selectedGroup ?? myGroups.groups.find((group) => !group.deactivated)
  const responsibleDraft = responsible ?? responsibleDraftOfGroup(prefill ?? undefined)

  return {
    myGroups,
    ownerType,
    setOwnerType,
    selectedGroup,
    setSelectedGroup,
    groupCheck,
    pendingGrants,
    setPendingGrants,
    responsibleDraft,
    setResponsible,
    responsibleCheck,
    ownerId: ownerType === 'GROUP' ? (selectedGroup?.id ?? null) : null,
    failed: groupCheck.error !== null || responsibleCheck.error !== null,
    /** The wizard's footer note on this step, null without pending grants. */
    pendingNote:
      pendingGrants.length === 0
        ? null
        : pendingGrants.length === 1
          ? '1 Freigabe vorgemerkt'
          : `${pendingGrants.length} Freigaben vorgemerkt`,
    /**
     * Whether the step may be left; with `withResponsible` both fields report at once and the
     * focus goes to the first one missing.
     */
    check(withResponsible: boolean): boolean {
      const unitThere =
        !withResponsible || responsibleCheck.check(responsibleRequest(responsibleDraft) !== null)
      const groupThere = groupCheck.check(ownerType !== 'GROUP' || selectedGroup !== null)
      return groupThere && unitThere
    },
  }
}

export type AssetSharing = ReturnType<typeof useAssetSharing>
