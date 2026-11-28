import Box from '@mui/material/Box'
import Stack from '@mui/material/Stack'
import CorporateFareOutlinedIcon from '@mui/icons-material/CorporateFareOutlined'
import GroupWorkOutlinedIcon from '@mui/icons-material/GroupWorkOutlined'
import type { GroupListResponse } from '@/shared/api/types'
import { InfoHint } from '@/shared/ui/list/AdminList'
import OriginTag from '@/shared/ui/list/OriginTag'
import { groupOriginExplanation } from './groupListLabels'

/**
 * The origin of a group, built like the origin of an account: „Intern" for a
 * group of this installation, building and provider name for a group of an identity provider.
 * Behind the provider an info icon explains in full sentences what this origin means for the
 * members - so the kind of a group needs no column of its own.
 */
export default function GroupOriginTag({ group }: { group: GroupListResponse }) {
  const internal = !group.provider
  const label = group.provider?.displayName ?? 'Intern'
  const Icon = internal ? GroupWorkOutlinedIcon : CorporateFareOutlinedIcon
  const tag = <OriginTag icon={Icon} own={internal} label={label} />
  const explanation = groupOriginExplanation(group)
  if (!explanation) return tag
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', minWidth: 0 }}>
      <Box sx={{ minWidth: 0 }} title={label}>
        {tag}
      </Box>
      <Box sx={{ flex: 'none', display: 'inline-flex' }}>
        <InfoHint label="Herkunft" reason={explanation} />
      </Box>
    </Stack>
  )
}
