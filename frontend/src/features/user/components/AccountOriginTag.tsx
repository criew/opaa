import Tooltip from '@mui/material/Tooltip'
import CorporateFareOutlinedIcon from '@mui/icons-material/CorporateFareOutlined'
import KeyOutlinedIcon from '@mui/icons-material/KeyOutlined'
import type { AccountResponse } from '@/shared/api/types'
import { accountOriginLabel, isLocalAccount } from './accountLabels'
import OriginTag from '@/shared/ui/list/OriginTag'

/**
 * An account's origin: key and „Lokal" for an account of this installation,
 * building and provider name for an account of an identity provider. The icon carries no meaning
 * of its own - the word next to it does (guidelines 1.2); a removed provider names in the tooltip
 * the issuer under which the account was created.
 */
export default function AccountOriginTag({ account }: { account: AccountResponse }) {
  const local = isLocalAccount(account)
  const label = accountOriginLabel(account)
  const Icon = local ? KeyOutlinedIcon : CorporateFareOutlinedIcon
  const tag = <OriginTag icon={Icon} own={local} label={label} />
  // A truncated provider name and the issuer of an account without a provider row both belong in
  // the tooltip - the cell is narrow, the association must still stay unambiguous.
  return <Tooltip title={local ? '' : `${label} · Issuer: ${account.issuer}`}>{tag}</Tooltip>
}
