import type { NotificationResponse } from '@/shared/api/types'
import { apiClient as client, apiRequest } from '@/shared/api/api'

// minimal in-app notification, deliberately narrow (see io.opaa.notification.Notification's
// Javadoc) - currently only used for "your library was associated into a mixed-audience space".
export async function getNotifications(): Promise<NotificationResponse[]> {
  return apiRequest(() => client.get<NotificationResponse[]>('/v1/notifications'))
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  await apiRequest(() => client.post(`/v1/notifications/${notificationId}/read`))
}
