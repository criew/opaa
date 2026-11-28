import LinkDialog from '@/shared/ui/dialog/LinkDialog'

export interface AuditorSetupLink {
  person: string
  email: string | null
  url: string
}

/**
 * The one-time display of the link with which a new person of the revision sets her password.
 * Only the confirming auditor sees it - it is neither mailed nor shown to the system
 * administration - and closes only through the button, since Escape or a click outside would
 * destroy a value that exists exactly once.
 */
export default function AuditorSetupLinkDialog({
  link,
  onClose,
}: {
  link: AuditorSetupLink | null
  onClose: () => void
}) {
  if (!link) return null
  const { person, email, url } = link

  return (
    <LinkDialog
      titleId="auditor-setup-link-title"
      title={`Link zum Passwort für „${person}“`}
      email={email}
      warning="Übergeben Sie den Link der Person selbst, persönlich oder auf einem Weg, den die Systemverwaltung nicht einsehen kann. Er wird nicht per E-Mail versandt."
      url={url}
      valueTestId="auditor-setup-link-value"
      lostHint="Der Link wird nur jetzt angezeigt. Geht er verloren, entzieht die Systemverwaltung die Rolle und beantragt sie neu; die Bestätigung erzeugt dann einen neuen Link."
      onClose={onClose}
    />
  )
}
