import type { ReactNode } from 'react'
import Typography from '@mui/material/Typography'
import type { AssetType } from '@/shared/api/types'
import AssetOwnerFields from './AssetOwnerFields'
import AssetRightsFields from './AssetRightsFields'
import ResponsibleUnitField from './ResponsibleUnitField'
import type { AssetSharing } from './useAssetSharing'

/**
 * The step „Freigaben“ of an asset wizard: owner, the responsible unit where `withResponsible`,
 * and the grants to apply after creation. Changing an answer clears its error.
 */
export default function AssetSharingStep({
  idPrefix,
  assetType,
  sharing,
  withResponsible = false,
  intro,
}: {
  idPrefix: string
  assetType: AssetType
  sharing: AssetSharing
  withResponsible?: boolean
  /** A sentence above the fields. */
  intro?: ReactNode
}) {
  const { groupCheck, responsibleCheck } = sharing
  return (
    <>
      {intro && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {intro}
        </Typography>
      )}
      <AssetOwnerFields
        idPrefix={idPrefix}
        assetType={assetType}
        ownerType={sharing.ownerType}
        onOwnerTypeChange={(next) => {
          groupCheck.clear()
          sharing.setOwnerType(next)
        }}
        myGroups={sharing.myGroups}
        selectedGroup={sharing.selectedGroup}
        onSelectedGroupChange={(group) => {
          groupCheck.clear()
          sharing.setSelectedGroup(group)
        }}
        groupError={groupCheck.error}
        groupInputRef={groupCheck.ref}
      />
      {withResponsible && (
        <ResponsibleUnitField
          id={`${idPrefix}-responsible`}
          groups={sharing.myGroups.groups}
          value={sharing.responsibleDraft}
          onChange={(next) => {
            responsibleCheck.clear()
            sharing.setResponsible(next)
          }}
          error={responsibleCheck.error}
          inputRef={responsibleCheck.ref}
        />
      )}
      <AssetRightsFields
        pendingGrants={sharing.pendingGrants}
        onPendingGrantsChange={sharing.setPendingGrants}
      />
    </>
  )
}
