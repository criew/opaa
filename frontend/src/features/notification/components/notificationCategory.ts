import type { NotificationType } from '@/shared/api/types'

/** The filter groups of the notification panel, in the order its chips stand. */
export const NOTIFICATION_CATEGORIES = [
  'ACCOUNT',
  'KNOWLEDGE',
  'CONNECTIONS',
  'ADMINISTRATION',
  'REVISION',
] as const

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number]

export const NOTIFICATION_CATEGORY_LABELS: Record<NotificationCategory, string> = {
  ACCOUNT: 'Konto & Rechte',
  KNOWLEDGE: 'Wissen & Teilen',
  CONNECTIONS: 'Verbindungen',
  ADMINISTRATION: 'Systemverwaltung',
  REVISION: 'Revision',
}

/**
 * The filter group of a type. Exhaustive on purpose: a new type does not compile until it is
 * placed.
 */
export function notificationCategory(type: NotificationType): NotificationCategory {
  switch (type) {
    case 'GROUP_MEMBER_ADDED':
    case 'GROUP_MEMBER_REMOVED':
    case 'SELF_DISCLOSURE_STARTED':
      return 'ACCOUNT'
    case 'ASSET_ASSOCIATED_TO_MIXED_SPACE':
    case 'PRIVATE_LIBRARY_RELEASED':
    case 'SOURCE_FULL_SYNC_FORCED':
      return 'KNOWLEDGE'
    case 'CONNECTION_EXPIRED':
    case 'CONNECTION_ENDED':
    case 'CONNECTION_EXPIRING':
    case 'SOURCE_CONNECTION_EXPIRING':
    case 'SOURCE_CONNECTION_EXPIRED':
    case 'SOURCE_CONNECTION_ENDED':
      return 'CONNECTIONS'
    case 'CONNECTION_PROFILE_SECRET_EXPIRING':
    case 'EXTERNAL_ACCESS_MASS_RETRIEVAL':
      return 'ADMINISTRATION'
    case 'AUDITOR_ROLE_REQUESTED':
    case 'AUDITOR_ROLE_GRANTED':
    case 'AUDITOR_ROLE_REVOKED':
    case 'MAIL_CONFIGURATION_CHANGED':
    case 'IDENTITY_PROVIDER_TRUST_CHANGED':
      return 'REVISION'
    default: {
      const unknown: never = type
      throw new Error(`Unknown notification type ${String(unknown)}`)
    }
  }
}
