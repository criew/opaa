import Tooltip from '@mui/material/Tooltip'
import CorporateFareOutlinedIcon from '@mui/icons-material/CorporateFareOutlined'
import KeyOutlinedIcon from '@mui/icons-material/KeyOutlined'
import type { AccountResponse } from '@/shared/api/types'
import { accountOriginLabel, isLocalAccount } from './accountLabels'
import OriginTag from '@/shared/ui/list/OriginTag'

/**
 * An account's origin: key and „Lokal", or building and provider name. The word carries the
 * meaning, not the icon (guidelines 1.2); for a removed provider the tooltip names the issuer.
 */
export default function AccountOriginTag({ account }: { account: AccountResponse }) {
  const local = isLocalAccount(account)
  const label = accountOriginLabel(account)
  const Icon = local ? KeyOutlinedIcon : CorporateFareOutlinedIcon
  const tag = <OriginTag icon={Icon} own={local} label={label} />
  // The tooltip holds the full provider name and the issuer, as the cell truncates.
  return <Tooltip title={local ? '' : `${label} · Issuer: ${account.issuer}`}>{tag}</Tooltip>
}
