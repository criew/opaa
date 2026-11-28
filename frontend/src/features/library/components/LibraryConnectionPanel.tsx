import { useState } from 'react'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import type { ConnectionProfileRef, SourceTypeKey } from '@/shared/api/types'
import { useSourceTypes } from '@/features/connection'
import { confirmAction } from '@/shared/stores/confirmStore'
import { useLibraryStore } from '../stores/libraryStore'
import { notify } from '@/shared/stores/notificationStore'
import LibraryConnectionDialog, { type ConnectableLibrary } from './LibraryConnectionDialog'
import { errorMessage } from '@/shared/utils/errorMessage'

interface LibraryConnectionPanelProps {
  libraryId: string
  sourceType: SourceTypeKey
  /** Address, settings and whether a secret is held - what a switch is tested with. */
  library: ConnectableLibrary
  connectionProfile?: ConnectionProfileRef | null
  /** The library's profile was deleted ("Zugang entfernt") - not the same as an own address. */
  connectionProfileRemoved?: boolean
  /** A private library is never released from its profile, only moved to one with its owner's account. */
  privateLibrary?: boolean
  /** Opens „Quelle bearbeiten“ - after a switch that discarded the secret; absent where it has none. */
  onEditSource?: () => void
  /** Whether the dialog to connect or switch is open - also opened from the notices above. */
  dialogOpen: boolean
  onDialogOpenChange: (open: boolean) => void
}

/**
 * The profile of a library in the Bereich „Anbindung“, for its managers: which one it runs on and
 * the actions „Zugang zuordnen“, „Zugang wechseln“ and „Zuordnung entfernen“ - the last one not where the
 * type is usable only through profiles. A type without profiles shows nothing here.
 */
export default function LibraryConnectionPanel({
  libraryId,
  sourceType,
  library,
  connectionProfile,
  connectionProfileRemoved = false,
  privateLibrary = false,
  onEditSource,
  dialogOpen,
  onDialogOpenChange,
}: LibraryConnectionPanelProps) {
  const { sourceTypes } = useSourceTypes()
  const releaseLibraryFromProfile = useLibraryStore((s) => s.releaseLibraryFromProfile)
  const [releasing, setReleasing] = useState(false)
  const descriptor = sourceTypes.find((d) => d.type === sourceType)
  const admitsProfiles = descriptor !== undefined && descriptor.profileSupport !== 'FORBIDDEN'
  const current = connectionProfile ?? null

  async function handleRelease() {
    if (!current) return
    const confirmed = await confirmAction({
      question: `Zuordnung zu „${current.name}“ entfernen?`,
      consequence:
        'Die Bibliothek behält ihre Adresse und ihre Zugangsdaten und läuft mit ihnen als eigene Adresse weiter.',
      confirmLabel: 'Entfernen',
      tone: 'caution',
    })
    if (!confirmed) return
    setReleasing(true)
    try {
      await releaseLibraryFromProfile(libraryId)
      notify(`Die Zuordnung zu „${current.name}“ ist entfernt.`, 'success')
    } catch (err) {
      notify(errorMessage(err, 'Die Zuordnung ließ sich nicht entfernen.'), 'error')
    } finally {
      setReleasing(false)
    }
  }

  if (!current && !connectionProfileRemoved && !admitsProfiles) return null

  return (
    <Stack
      direction="row"
      spacing={1}
      useFlexGap
      sx={{ alignItems: 'center', flexWrap: 'wrap' }}
      data-testid="connection-profile-panel"
    >
      <Typography variant="body2" data-testid="connection-profile">
        {current
          ? `Zugang: ${current.name}`
          : connectionProfileRemoved
            ? 'Zugang: entfernt'
            : 'Zugang: keiner, eigene Adresse'}
      </Typography>
      {admitsProfiles && (
        <Button size="small" variant="outlined" onClick={() => onDialogOpenChange(true)}>
          {current ? 'Zugang wechseln' : 'Zugang zuordnen'}
        </Button>
      )}
      {admitsProfiles && current && !descriptor.profileRequired && !privateLibrary && (
        <Button
          size="small"
          variant="text"
          disabled={releasing}
          onClick={() => void handleRelease()}
        >
          Zuordnung entfernen
        </Button>
      )}
      {descriptor && admitsProfiles && (
        <LibraryConnectionDialog
          // a fresh instance on every opening starts without a previous choice or error
          key={dialogOpen ? 'connection-open' : 'connection-closed'}
          open={dialogOpen}
          onClose={() => onDialogOpenChange(false)}
          libraryId={libraryId}
          library={library}
          descriptor={descriptor}
          current={current}
          onEditSource={onEditSource}
          privateLibrary={privateLibrary}
        />
      )}
    </Stack>
  )
}
