import type { AssetOwnerType, GroupListResponse } from '@/shared/api/types'
import type { ConfluenceFullSyncRhythm, LibraryScheduleValues } from '../utils/librarySchedule'
import type { ReviewEntry } from './LibraryReviewStep'
import {
  STEP_MASTER_DATA,
  STEP_SHARING,
  STEP_SOURCE_SETUP,
  STEP_SOURCE_TYPE,
} from './libraryCreateWizard'
import { scheduleSummary } from './setup/scheduleSummary'
import type { SetupRowId } from './sourceCore/setupTypes'
import type { SourceFormContext, SourceRegistration } from './sourceCore/types'

interface LibraryReviewInput {
  sourceTypeName: string
  name: string
  description: string
  configuration: SourceRegistration['configuration']
  values: unknown
  formContext: SourceFormContext
  /** The chosen profile ahead of the connection summary, `null` without one. */
  connectionLead: string | null
  schedule: LibraryScheduleValues
  confluenceRhythm: ConfluenceFullSyncRhythm | undefined
  startFirstRun: boolean
  steps: readonly string[]
  ownerType: AssetOwnerType
  selectedGroup: GroupListResponse | null
  pendingGrantCount: number
  /** „Ändern“: to the step (and row) of the answer. */
  changeAt: (step: string, row?: SetupRowId | null) => void
}

/** The answers of the library wizard as the step „Prüfen“ lists them, in the order of the steps. */
export function libraryReviewEntries({
  sourceTypeName,
  name,
  description,
  configuration,
  values,
  formContext,
  connectionLead,
  schedule,
  confluenceRhythm,
  startFirstRun,
  steps,
  ownerType,
  selectedGroup,
  pendingGrantCount,
  changeAt,
}: LibraryReviewInput): ReviewEntry[] {
  const setup = configuration?.setup
  return [
    {
      label: 'Quellart',
      value: sourceTypeName,
      onChange: () => changeAt(STEP_SOURCE_TYPE),
    },
    { label: 'Name', value: name.trim(), onChange: () => changeAt(STEP_MASTER_DATA) },
    {
      label: 'Beschreibung',
      value: description.trim(),
      onChange: () => changeAt(STEP_MASTER_DATA),
    },
    ...(configuration && setup
      ? setup.sections.map((section) => ({
          label: section.id === 'connection' ? 'Verbindung' : 'Umfang',
          value:
            section.id === 'connection'
              ? [connectionLead, section.summary(values, formContext)]
                  .filter((part) => typeof part === 'string' && part !== '')
                  .join(' · ') || null
              : section.summary(values, formContext),
          onChange: () => changeAt(STEP_SOURCE_SETUP, section.id),
        }))
      : []),
    ...(configuration
      ? [
          {
            label: 'Zeitplan',
            value: `${scheduleSummary(schedule, confluenceRhythm)}${startFirstRun ? ' · erste Indizierung sofort' : ''}`,
            onChange: () => changeAt(STEP_SOURCE_SETUP, 'schedule' as const),
          },
        ]
      : []),
    ...(steps.includes(STEP_SHARING)
      ? [
          {
            label: 'Eigentum',
            value: ownerType === 'GROUP' ? `Gruppe ${selectedGroup?.name ?? ''}` : 'Mein Konto',
            onChange: () => changeAt(STEP_SHARING),
          },
          {
            label: 'Freigaben',
            value:
              pendingGrantCount === 0
                ? 'keine'
                : pendingGrantCount === 1
                  ? '1 vorgemerkt'
                  : `${pendingGrantCount} vorgemerkt`,
            onChange: () => changeAt(STEP_SHARING),
          },
        ]
      : []),
  ]
}
