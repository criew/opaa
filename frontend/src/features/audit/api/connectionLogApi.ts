import type {
  ConnectionLogEventType,
  ConnectionLogPage,
  ConnectionLogProfile,
  ConnectionLogRetentionResponse,
} from '@/shared/api/types'
import { apiClient as client, apiRequest } from '@/shared/api/api'

/** The parameters of one bounded read of the connection log; reason and window are mandatory. */
export interface ConnectionLogQuery {
  from: string
  to: string
  reason: string
  eventType?: ConnectionLogEventType
  profileId?: string
  page?: number
}

/**
 * One page of the connection log (AUDITOR only). The backend refuses a window over 92 days or a
 * page beyond its depth instead of trimming, and records every read, the refused one included.
 */
export async function listConnectionLog(query: ConnectionLogQuery): Promise<ConnectionLogPage> {
  return apiRequest(() =>
    client.get<ConnectionLogPage>('/v1/audit/connection-log', {
      params: {
        from: query.from,
        to: query.to,
        reason: query.reason,
        eventType: query.eventType,
        profileId: query.profileId,
        page: query.page ?? 0,
      },
    }),
  )
}

/**
 * The profiles the connection log has entries for, by their last logged name, deleted ones
 * included (AUDITOR only) - the choices of the profile filter. Names no person and is not recorded.
 */
export async function listConnectionLogProfiles(): Promise<ConnectionLogProfile[]> {
  return apiRequest(() => client.get<ConnectionLogProfile[]>('/v1/audit/connection-log/profiles'))
}

const RETENTION = '/v1/admin/connection-log/retention'

/** The retention period of the connection log (system administration only). */
export async function getConnectionLogRetention(): Promise<ConnectionLogRetentionResponse> {
  return apiRequest(() => client.get<ConnectionLogRetentionResponse>(RETENTION))
}

export async function updateConnectionLogRetention(
  retentionMonths: number,
): Promise<ConnectionLogRetentionResponse> {
  return apiRequest(() =>
    client.put<ConnectionLogRetentionResponse>(RETENTION, {
      retentionMonths,
    }),
  )
}
