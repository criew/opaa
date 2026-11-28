import type { LocalUserResponse } from '@/shared/api/types'
import LinkDialog from '@/shared/ui/dialog/LinkDialog'
import { SHOWN_ONCE_HINT } from './localUserLabels'

/**
 * The one-time display of a handover link (ADR-0033 Entscheidung 12) - as with the
 * invitation link only when the mail did not go out. A dialog of its own next to
 * {@link ./SetupLinkDialog}, because this link does something else and the warning about it is
 * a different one: whoever redeems it changes the account's identity.
 */
export default function HandoverLinkDialog({
  handover,
  onClose,
}: {
  handover: { user: LocalUserResponse; url: string } | null
  onClose: () => void
}) {
  if (!handover) return null
  const { user, url } = handover

  return (
    <LinkDialog
      titleId="handover-link-title"
      title={`Link zur Kontoübergabe für „${user.displayName}“`}
      email={user.email}
      warning="Der Link konnte nicht per E-Mail zugestellt werden. Übergeben Sie ihn der Person auf einem Weg, auf dem Sie sicher sind, dass Sie mit ihr sprechen — wer ihn einlöst, bestimmt die Anbieteridentität des Kontos."
      url={url}
      valueTestId="handover-link-value"
      lostHint={SHOWN_ONCE_HINT}
      onClose={onClose}
    />
  )
}
