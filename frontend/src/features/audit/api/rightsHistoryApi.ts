import type { AccessAsOfObjectType, AccessAsOfPage } from '@/shared/api/types'
import { apiClient, apiRequest } from '@/shared/api/api'

/** The parameters of the point-in-time report — exactly one named object per query. */
export interface AccessAsOfQuery {
  objectType: AccessAsOfObjectType
  objectId: string
  from: string
  to: string
  reason: string
  page?: number
}

/**
 * Who was allowed to read this object in this period. The backend rejects a too wide window or too
 * large response instead of truncating and logs every request, rejected ones too. Page size is set
 * server-side; `page` goes up to 49.
 */
export async function getAccessAsOf(query: AccessAsOfQuery): Promise<AccessAsOfPage> {
  return apiRequest(() =>
    apiClient.get<AccessAsOfPage>('/v1/audit/access-as-of', {
      params: {
        objectType: query.objectType,
        objectId: query.objectId,
        from: query.from,
        to: query.to,
        reason: query.reason,
        page: query.page ?? 0,
      },
    }),
  )
}
