import type {
  AssetOwnerType,
  GroupListResponse,
  LibraryRequest,
  PendingSourceConnection,
  SourceTypeKey,
} from '@/shared/api/types'
import {
  scheduleUpdateFrom,
  type ConfluenceFullSyncRhythm,
  type LibraryScheduleValues,
} from '../utils/librarySchedule'
import {
  connectionFields,
  payloadUnder,
  type SourceConnection,
} from './sourceCore/sourceConnection'
import type { SourceFormContext, SourceRegistration } from './sourceCore/types'

interface LibraryCreateInput {
  name: string
  description: string
  sourceType: SourceTypeKey
  configuration: SourceRegistration['configuration']
  values: unknown
  formContext: SourceFormContext
  uploadLibrary: boolean
  schedule: LibraryScheduleValues
  confluenceRhythm: ConfluenceFullSyncRhythm | undefined
  privateLibrary: boolean
  ownerType: AssetOwnerType
  selectedGroup: GroupListResponse | null
  connection: SourceConnection | undefined
  pendingConnection: PendingSourceConnection | null
  /** The group answers for the connected source; only with a pending connection and a group. */
  groupResponsible: boolean
  responsibleIsGroup: boolean
}

/**
 * The creation request of the library wizard. Creation and schedule are set atomically; an upload
 * library gets none (only DISABLED). A private library belongs to the caller alone.
 */
export function libraryCreateRequest({
  name,
  description,
  sourceType,
  configuration,
  values,
  formContext,
  uploadLibrary,
  schedule,
  confluenceRhythm,
  privateLibrary,
  ownerType,
  selectedGroup,
  connection,
  pendingConnection,
  groupResponsible,
  responsibleIsGroup,
}: LibraryCreateInput): LibraryRequest {
  const source = configuration
    ? payloadUnder(configuration.toPayload(values), connectionFields(formContext))
    : {}
  const scheduled = !uploadLibrary
    ? scheduleUpdateFrom(schedule, confluenceRhythm, 'create')
    : undefined
  const sourceSettings =
    source.sourceSettings || scheduled?.sourceSettings
      ? { ...source.sourceSettings, ...scheduled?.sourceSettings }
      : undefined
  const owner = privateLibrary ? 'USER' : ownerType
  return {
    name: name.trim(),
    description: description.trim() || undefined,
    ownerType: owner,
    ownerId: owner === 'GROUP' ? (selectedGroup?.id ?? undefined) : undefined,
    sourceType,
    ...(connection ? { connectionProfileId: connection.profileId } : {}),
    ...(privateLibrary ? { privateLibrary: true } : {}),
    ...(pendingConnection ? { pendingConnectionId: pendingConnection.id } : {}),
    ...(pendingConnection && groupResponsible && responsibleIsGroup && selectedGroup
      ? { sourceConnectionResponsible: { type: 'GROUP' as const, id: selectedGroup.id } }
      : {}),
    ...source,
    sourceSettings,
    ...(scheduled ? { schedule: scheduled.schedule } : {}),
  }
}
