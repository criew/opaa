import type { Ref } from 'react'
import Box from '@mui/material/Box'
import type { ConnectionProfileOptionsState } from '@/features/connection'
import type {
  ConnectionProfileOption,
  PendingSourceConnection,
  SourceTypeDescriptor,
} from '@/shared/api/types'
import type { ConfluenceFullSyncRhythm, LibraryScheduleValues } from '../utils/librarySchedule'
import ConnectionProfileSelect from './ConnectionProfileSelect'
import { onlyPersons } from './connectionChoice'
import SourceConsentPanel from './SourceConsentPanel'
import SourceSetupRows, { type SourceSetupHandle } from './setup/SourceSetupRows'
import type { SetupRowId, SourceSetupSpec } from './sourceCore/setupTypes'
import type { SourceFormContext } from './sourceCore/types'

interface CreateSourceSetupStepProps {
  showConnectionSelect: boolean
  descriptor: SourceTypeDescriptor | undefined
  profileOptions: ConnectionProfileOptionsState
  connectionChoice: string | null
  onChooseConnection: (next: string) => void
  /** Leads the summary of „Verbindung“: the chosen Zugang. */
  connectionLead: string | null
  /** The profile whose source needs the provider's consent before the form shows. */
  consentProfile: ConnectionProfileOption | undefined
  pendingConnection: PendingSourceConnection | null
  serviceAccountConfirmed: boolean
  onServiceAccountConfirmedChange: (checked: boolean) => void
  confirmationMissing: boolean
  connectingSource: boolean
  onConnectSource: () => void
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setup: SourceSetupSpec<any>
  awaitsConsent: boolean
  setupRef: Ref<SourceSetupHandle>
  initialRow: SetupRowId | null
  values: unknown
  formContext: SourceFormContext
  onSourceChange: (patch: object) => void
  schedule: LibraryScheduleValues
  onScheduleChange: (patch: Partial<LibraryScheduleValues>) => void
  confluenceRhythm: ConfluenceFullSyncRhythm | undefined
  startFirstRun: boolean
  onStartFirstRunChange: (checked: boolean) => void
  firstRunHint: string
  /** How many ways of connection there are to choose from. */
  connectionChoices: number
}

/**
 * The step „Quelle einrichten" as summary rows: Verbindung (with the way of connection and the
 * consent at the provider), Umfang and Zeitplan; the first row that needs input is open.
 */
export default function CreateSourceSetupStep({
  showConnectionSelect,
  descriptor,
  profileOptions,
  connectionChoice,
  onChooseConnection,
  connectionLead,
  consentProfile,
  pendingConnection,
  serviceAccountConfirmed,
  onServiceAccountConfirmedChange,
  confirmationMissing,
  connectingSource,
  onConnectSource,
  setup,
  awaitsConsent,
  setupRef,
  initialRow,
  values,
  formContext,
  onSourceChange,
  schedule,
  onScheduleChange,
  confluenceRhythm,
  startFirstRun,
  onStartFirstRunChange,
  firstRunHint,
  connectionChoices,
}: CreateSourceSetupStepProps) {
  const prelude =
    (showConnectionSelect && descriptor) || consentProfile ? (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        {showConnectionSelect && descriptor && (
          <ConnectionProfileSelect
            descriptor={descriptor}
            state={profileOptions}
            value={connectionChoice}
            onChange={onChooseConnection}
            offerOwnAddress
            offerPrivate
            idPrefix="library-create"
          />
        )}
        {consentProfile && (
          <SourceConsentPanel
            profileName={consentProfile.name}
            pending={pendingConnection}
            confirmed={serviceAccountConfirmed}
            onConfirmedChange={onServiceAccountConfirmedChange}
            confirmationMissing={confirmationMissing}
            busy={connectingSource}
            onConnect={onConnectSource}
          />
        )}
      </Box>
    ) : undefined
  // Without a way of connection or before the consent, the fields have nothing to sign in with.
  const ready = connectionChoice !== null && !awaitsConsent
  // The type's descriptor: its address rule wins over the connector's own note.
  const described = descriptor
    ? { ...setup, fixedAddress: Boolean(descriptor.serverAddress.fixed) }
    : setup
  const shownSetup = ready
    ? described
    : {
        ...described,
        sections: setup.sections.filter((s) => s.id !== 'connection'),
        probe: undefined,
      }
  return (
    <Box>
      <SourceSetupRows
        // A new way of connection restarts the rows, so no test result outlives it.
        key={connectionChoice ?? 'none'}
        ref={setupRef}
        mode="create"
        spec={shownSetup}
        values={values}
        onChange={onSourceChange}
        context={formContext}
        schedule={schedule}
        onScheduleChange={onScheduleChange}
        rhythm={confluenceRhythm}
        firstRun={{ value: startFirstRun, onChange: onStartFirstRunChange, hint: firstRunHint }}
        connectionPrelude={prelude}
        connectionLead={connectionLead}
        // Nothing to fill in under „Verbindung“ opens „Umfang“, unless the one way was preselected
        // and is private: then the open row shows its consequence.
        initialRow={
          initialRow === 'connection' &&
          setup.quietConnection &&
          connectionChoices === 1 &&
          connectionChoice !== null &&
          !awaitsConsent &&
          !(formContext.privateLibrary && descriptor && onlyPersons(descriptor))
            ? 'scope'
            : initialRow
        }
      />
    </Box>
  )
}
