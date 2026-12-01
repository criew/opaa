import { useCallback, useEffect, useState } from 'react'
import Badge from '@mui/material/Badge'
import IconButton from '@mui/material/IconButton'
import NotificationsIcon from '@mui/icons-material/Notifications'
import { useNavigate } from 'react-router'
import type { NotificationResponse } from '@/shared/api/types'
import { useAuthStore } from '@/shared/session/authStore'
import { confirmAction } from '@/shared/stores/confirmStore'
import { notify } from '@/shared/stores/notificationStore'
import { tipTrigger } from '@/shared/ui/a11y/tourAnchor'
import { errorMessage } from '@/shared/utils/errorMessage'
import NotificationPanel, { type NotificationLoad } from './NotificationPanel'
import {
  deleteNotification,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../api/notificationApi'

/** Highest count the badge spells out; beyond it, it shows "99+". */
const BADGE_MAX = 99

/**
 * The bell with the unread badge; it opens the notification panel on the right. Loaded on mount
 * and on every opening; no push.
 */
export default function NotificationBell() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const [notifications, setNotifications] = useState<NotificationResponse[]>([])
  const [load, setLoad] = useState<NotificationLoad>('loading')
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()

  const refresh = useCallback(() => {
    setLoad('loading')
    void getNotifications()
      .then((loaded) => {
        setNotifications(loaded)
        setLoad('ready')
      })
      // The last loaded state stays visible; the panel shows the error only when it has nothing.
      .catch(() => setLoad('error'))
  }, [])

  useEffect(() => {
    if (!isAuthenticated) return
    void getNotifications()
      .then((loaded) => {
        setNotifications(loaded)
        setLoad('ready')
      })
      .catch(() => setLoad('error'))
  }, [isAuthenticated])

  if (!isAuthenticated) return null

  const unreadCount = notifications.filter((n) => !n.readAt).length

  function handleOpen() {
    setOpen(true)
    refresh()
  }

  function markLocallyRead(ids: Set<string>) {
    const now = new Date().toISOString()
    setNotifications((prev) =>
      prev.map((n) => (ids.has(n.id) && !n.readAt ? { ...n, readAt: now } : n)),
    )
  }

  async function handleMarkRead(notification: NotificationResponse) {
    if (notification.readAt) return
    try {
      await markNotificationRead(notification.id)
      markLocallyRead(new Set([notification.id]))
    } catch (err) {
      notify(
        errorMessage(err, 'Die Benachrichtigung konnte nicht als gelesen markiert werden.'),
        'error',
      )
    }
  }

  async function handleMarkAllRead() {
    try {
      await markAllNotificationsRead()
      markLocallyRead(new Set(notifications.map((n) => n.id)))
    } catch (err) {
      notify(
        errorMessage(err, 'Die Benachrichtigungen konnten nicht als gelesen markiert werden.'),
        'error',
      )
    }
  }

  async function handleDelete(notification: NotificationResponse) {
    const confirmed = await confirmAction({
      question: 'Diese Benachrichtigung löschen?',
      consequence: `„${notification.title}“ verschwindet endgültig, auch aus der Selbstauskunft.`,
      confirmLabel: 'Löschen',
      tone: 'danger',
    })
    if (!confirmed) return
    try {
      await deleteNotification(notification.id)
      setNotifications((prev) => prev.filter((n) => n.id !== notification.id))
      notify('Benachrichtigung gelöscht.', 'success')
    } catch (err) {
      notify(errorMessage(err, 'Die Benachrichtigung konnte nicht gelöscht werden.'), 'error')
    }
  }

  function handleOpenTarget(notification: NotificationResponse, target: string) {
    setOpen(false)
    void navigate(target)
    // Stays unread if marking fails - no blocker for the way to the object.
    if (!notification.readAt) {
      void markNotificationRead(notification.id)
        .then(() => markLocallyRead(new Set([notification.id])))
        .catch(() => undefined)
    }
  }

  return (
    <>
      <IconButton
        onClick={handleOpen}
        // The badge text is the button's only visible text, so the name carries it word for word
        // (WCAG 2.5.3): "99+" beyond the badge's maximum, nothing at all while there is no unread.
        aria-label={
          unreadCount > 0
            ? `Benachrichtigungen, ${unreadCount > BADGE_MAX ? `${BADGE_MAX}+` : unreadCount} ungelesen`
            : 'Benachrichtigungen, keine ungelesenen'
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        {...(unreadCount > 0 ? tipTrigger('unread-notifications') : {})}
      >
        {unreadCount > 0 ? (
          <Badge badgeContent={unreadCount} max={BADGE_MAX} color="error">
            <NotificationsIcon />
          </Badge>
        ) : (
          <NotificationsIcon />
        )}
      </IconButton>
      <NotificationPanel
        open={open}
        onClose={() => setOpen(false)}
        notifications={notifications}
        load={load}
        onRetry={refresh}
        onOpen={handleOpenTarget}
        onMarkRead={(n) => void handleMarkRead(n)}
        onMarkAllRead={() => void handleMarkAllRead()}
        onDelete={(n) => void handleDelete(n)}
      />
    </>
  )
}
