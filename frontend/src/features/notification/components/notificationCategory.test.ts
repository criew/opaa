import { describe, expect, it } from 'vitest'
import type { NotificationType } from '@/shared/api/types'
import { notificationCategory } from './notificationCategory'

describe('notificationCategory', () => {
  it.each<[NotificationType, string]>([
    ['GROUP_MEMBER_ADDED', 'ACCOUNT'],
    ['SELF_DISCLOSURE_STARTED', 'ACCOUNT'],
    ['ASSET_ASSOCIATED_TO_MIXED_SPACE', 'KNOWLEDGE'],
    ['SOURCE_CONNECTION_EXPIRED', 'CONNECTIONS'],
    ['EXTERNAL_ACCESS_MASS_RETRIEVAL', 'ADMINISTRATION'],
    ['AUDITOR_ROLE_REQUESTED', 'REVISION'],
  ])('puts %s into %s', (type, category) => {
    expect(notificationCategory(type)).toBe(category)
  })
})
