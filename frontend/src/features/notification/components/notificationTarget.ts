import type { NotificationResponse } from '@/shared/api/types'
import { isFeatureEnabled } from '@/shared/session/authStore'
import {
  AUDITOR_ROLE_REQUESTS_ROUTE,
  CONNECTED_ACCOUNTS_ROUTE,
  CONNECTION_PROFILES_ROUTE,
  EXTERNAL_TOOLS_TOKENS_ROUTE,
  agentRoute,
  connectionProfileRoute,
  documentTemplateRoute,
  promptLibraryRoute,
} from '@/shared/routes'

/** Where a notification leads when clicked; `null` keeps it a plain entry. */
export function notificationTarget({
  type,
  objectType,
  objectId,
}: Pick<NotificationResponse, 'type' | 'objectId'> &
  Partial<Pick<NotificationResponse, 'objectType'>>): string | null {
  switch (type) {
    case 'CONNECTION_EXPIRED':
    case 'CONNECTION_ENDED':
    case 'CONNECTION_EXPIRING':
      return CONNECTED_ACCOUNTS_ROUTE
    // the object is the profile whose secret expires
    case 'CONNECTION_PROFILE_SECRET_EXPIRING':
      return objectId ? connectionProfileRoute(objectId) : CONNECTION_PROFILES_ROUTE
    // the list only, never narrowed to the token's person: the alert serves an incident, not a
    // look at one employee; switched off (ADR-0044), there is no list to lead to
    case 'EXTERNAL_ACCESS_MASS_RETRIEVAL':
      return isFeatureEnabled('externalAccess') ? EXTERNAL_TOOLS_TOKENS_ROUTE : null
    // the object is the library whose own source connection is meant
    case 'SOURCE_CONNECTION_EXPIRING':
    case 'SOURCE_CONNECTION_EXPIRED':
    case 'SOURCE_CONNECTION_ENDED':
      return objectId ? `/libraries/${objectId}?tab=quelle` : null
    // the owner's asset, or the space when several of her assets came in at once
    case 'ASSET_ASSOCIATED_TO_MIXED_SPACE':
      return objectId ? assetTarget(objectType, objectId) : null
    // the object is the library concerned
    case 'PRIVATE_LIBRARY_RELEASED':
    case 'SOURCE_FULL_SYNC_FORCED':
      return objectId ? `/libraries/${objectId}` : null
    // a plain member has no page of the group to go to
    case 'GROUP_MEMBER_ADDED':
    case 'GROUP_MEMBER_REMOVED':
      return null
    // a warning without a link, on purpose: it must not lead to the download
    case 'SELF_DISCLOSURE_STARTED':
      return null
    // the request waits for a decision of the revision; grant, withdrawal and a change of the mail
    // channels are notices only
    case 'AUDITOR_ROLE_REQUESTED':
      return AUDITOR_ROLE_REQUESTS_ROUTE
    case 'AUDITOR_ROLE_GRANTED':
    case 'AUDITOR_ROLE_REVOKED':
    case 'MAIL_CONFIGURATION_CHANGED':
    case 'IDENTITY_PROVIDER_TRUST_CHANGED':
      return null
    default: {
      const unknown: never = type
      throw new Error(`Unknown notification type ${String(unknown)}`)
    }
  }
}

function assetTarget(
  objectType: NotificationResponse['objectType'] | undefined,
  objectId: string,
): string | null {
  switch (objectType) {
    case 'KNOWLEDGE_LIBRARY':
      return `/libraries/${objectId}`
    case 'PROMPT_LIBRARY':
      return promptLibraryRoute(objectId)
    case 'AGENT':
      return agentRoute(objectId)
    case 'DOCUMENT_TEMPLATE':
      return documentTemplateRoute(objectId)
    case 'SPACE':
      return `/spaces/${objectId}`
    default:
      return null
  }
}
