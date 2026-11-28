import type { LocalUserResponse, MailDeliveryPath } from '@/shared/api/types'
import LinkDialog from '@/shared/ui/dialog/LinkDialog'
import { MAIL_DELIVERY_PATH_TEXT, SHOWN_ONCE_HINT } from './localUserLabels'

export interface SetupLinkHandover {
  user: LocalUserResponse
  url: string
  deliveryPath?: MailDeliveryPath
  /** Which act produced the link - an invitation sets the first password, a reset replaces it. */
  kind: 'INVITE' | 'RESET'
}

/**
 * The one-time display of an invitation or reset link (ADR-0033 Entscheidung 11).
 * It appears only when the mail did not go out; the delivery path is stated as a sentence,
 * so that a handover outside the system stays distinguishable from a delivery.
 */
export default function SetupLinkDialog({
  handover,
  onClose,
}: {
  handover: SetupLinkHandover | null
  onClose: () => void
}) {
  if (!handover) return null
  const { user, url, deliveryPath, kind } = handover
  const title =
    kind === 'INVITE'
      ? `Einladungslink für „${user.displayName}“`
      : `Link zum Zurücksetzen für „${user.displayName}“`

  return (
    <LinkDialog
      titleId="setup-link-title"
      title={title}
      email={user.email}
      warning={deliveryPath && MAIL_DELIVERY_PATH_TEXT[deliveryPath]}
      url={url}
      valueTestId="setup-link-value"
      lostHint={SHOWN_ONCE_HINT}
      onClose={onClose}
    />
  )
}
