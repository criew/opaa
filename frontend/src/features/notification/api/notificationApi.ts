import type { NotificationResponse } from '@/shared/api/types'
import { apiClient as client, apiRequest } from '@/shared/api/api'

// Minimal in-app notifications (see io.opaa.notification.Notification).
export async function getNotifications(): Promise<NotificationResponse[]> {
  return apiRequest(() => client.get<NotificationResponse[]>('/v1/notifications'))
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  await apiRequest(() => client.post(`/v1/notifications/${notificationId}/read`))
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiRequest(() => client.post('/v1/notifications/read-all'))
}

export async function deleteNotification(notificationId: string): Promise<void> {
  await apiRequest(() => client.delete(`/v1/notifications/${notificationId}`))
}
