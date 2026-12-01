import { useMemo, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import ButtonBase from '@mui/material/ButtonBase'
import Chip from '@mui/material/Chip'
import IconButton from '@mui/material/IconButton'
import Stack from '@mui/material/Stack'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import visuallyHidden from '@mui/utils/visuallyHidden'
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined'
import DoneIcon from '@mui/icons-material/Done'
import type { NotificationResponse } from '@/shared/api/types'
import SidePanel from '@/shared/ui/dialog/SidePanel'
import { TextAction } from '@/shared/ui/DetailSection'
import EmptyState from '@/shared/ui/states/EmptyState'
import LoadError from '@/shared/ui/states/LoadError'
import LoadingState from '@/shared/ui/states/LoadingState'
import { fontSize, iconSize } from '@/shared/theme/tokens'
import { formatDateTime } from '@/shared/utils/formatDate'
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CATEGORY_LABELS,
  notificationCategory,
  type NotificationCategory,
} from './notificationCategory'
import { notificationTarget } from './notificationTarget'

const TITLE_ID = 'notification-panel-title'

export type NotificationLoad = 'loading' | 'ready' | 'error'

interface NotificationPanelProps {
  open: boolean
  onClose: () => void
  notifications: NotificationResponse[]
  load: NotificationLoad
  onRetry: () => void
  /** A click on an entry with a target: marks it read and leads there. */
  onOpen: (notification: NotificationResponse, target: string) => void
  onMarkRead: (notification: NotificationResponse) => void
  onMarkAllRead: () => void
  onDelete: (notification: NotificationResponse) => void
}

/**
 * The postbox: the caller's notifications, newest first, in a panel on the right (guidelines 5.6,
 * after the Belegfenster). Category chips narrow the list, each entry can be marked read or
 * deleted, and an entry with an object leads to it.
 */
export default function NotificationPanel({
  open,
  onClose,
  notifications,
  load,
  onRetry,
  onOpen,
  onMarkRead,
  onMarkAllRead,
  onDelete,
}: NotificationPanelProps) {
  const [filter, setFilter] = useState<NotificationCategory[]>([])
  const titleRef = useRef<HTMLHeadingElement>(null)

  // Every opening starts unfiltered. State adjustment during render.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setFilter([])
  }

  const present = useMemo(() => {
    const found = new Set(notifications.map((n) => notificationCategory(n.type)))
    return NOTIFICATION_CATEGORIES.filter((category) => found.has(category))
  }, [notifications])
  // A chosen category whose last entry was deleted no longer narrows anything.
  const activeFilter = filter.filter((category) => present.includes(category))
  const visible =
    activeFilter.length === 0
      ? notifications
      : notifications.filter((n) => activeFilter.includes(notificationCategory(n.type)))
  const unreadCount = notifications.filter((n) => !n.readAt).length

  function toggle(category: NotificationCategory) {
    setFilter((prev) =>
      prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category],
    )
  }

  function remove(notification: NotificationResponse) {
    // The deleted row takes its buttons with it; the focus waits on the panel title instead of
    // falling back to the page.
    titleRef.current?.focus()
    onDelete(notification)
  }

  return (
    <SidePanel
      open={open}
      onClose={onClose}
      title="Benachrichtigungen"
      titleId={TITLE_ID}
      titleRef={titleRef}
      below={
        unreadCount > 0 ? (
          <TextAction onClick={onMarkAllRead} sx={{ mt: 0.5 }}>
            Alle als gelesen markieren
          </TextAction>
        ) : undefined
      }
    >
      <Box
        data-list-scope
        sx={{ flex: 1, overflowY: 'auto', px: 3, pb: 2, display: 'flex', flexDirection: 'column' }}
      >
        {load === 'ready' && present.length > 1 && (
          <Stack
            direction="row"
            useFlexGap
            role="group"
            aria-label="Filter"
            sx={{ flexWrap: 'wrap', gap: 1, py: 1.5 }}
          >
            {present.map((category) => {
              const on = activeFilter.includes(category)
              return (
                <Chip
                  key={category}
                  label={NOTIFICATION_CATEGORY_LABELS[category]}
                  color={on ? 'primary' : 'default'}
                  variant={on ? 'filled' : 'outlined'}
                  aria-pressed={on}
                  onClick={() => toggle(category)}
                />
              )
            })}
          </Stack>
        )}

        {load === 'loading' && notifications.length === 0 ? (
          <Box sx={{ pt: 1.5 }}>
            <LoadingState shape="rows" />
          </Box>
        ) : load === 'error' && notifications.length === 0 ? (
          <Box sx={{ pt: 1.5 }}>
            <LoadError
              message="Benachrichtigungen konnten nicht geladen werden."
              onRetry={onRetry}
            />
          </Box>
        ) : notifications.length === 0 ? (
          <Box sx={{ pt: 1.5 }}>
            <EmptyState message="Keine Benachrichtigungen." />
          </Box>
        ) : visible.length === 0 ? (
          <EmptyState kind="noMatch" onReset={() => setFilter([])} />
        ) : (
          <Box component="ul" aria-labelledby={TITLE_ID} sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {visible.map((notification) => (
              <NotificationEntry
                key={notification.id}
                notification={notification}
                onOpen={onOpen}
                onMarkRead={onMarkRead}
                onDelete={remove}
              />
            ))}
          </Box>
        )}
        {load === 'error' && notifications.length > 0 && (
          <Box sx={{ pt: 1.5 }}>
            <LoadError
              message="Benachrichtigungen konnten nicht geladen werden."
              onRetry={onRetry}
              dense
            />
          </Box>
        )}
      </Box>
    </SidePanel>
  )
}

function NotificationEntry({
  notification,
  onOpen,
  onMarkRead,
  onDelete,
}: {
  notification: NotificationResponse
  onOpen: NotificationPanelProps['onOpen']
  onMarkRead: NotificationPanelProps['onMarkRead']
  onDelete: NotificationPanelProps['onDelete']
}) {
  const unread = !notification.readAt
  const target = notificationTarget(notification)
  const titleId = `notification-${notification.id}-title`
  const detailId = `notification-${notification.id}-detail`
  const category = NOTIFICATION_CATEGORY_LABELS[notificationCategory(notification.type)]

  const text = (
    <Box sx={{ minWidth: 0, textAlign: 'left' }}>
      <Typography
        id={titleId}
        component="span"
        sx={{
          display: 'block',
          fontSize: fontSize.text,
          fontWeight: unread ? 600 : 400,
          overflowWrap: 'anywhere',
        }}
      >
        {unread && (
          <Box component="span" sx={visuallyHidden}>
            Ungelesen:{' '}
          </Box>
        )}
        {notification.title}
      </Typography>
      <Box component="span" id={detailId} sx={{ display: 'block' }}>
        {notification.body && (
          <Typography
            component="span"
            sx={{
              display: 'block',
              fontSize: fontSize.meta,
              color: 'text.secondary',
              overflowWrap: 'anywhere',
              mt: 0.25,
            }}
          >
            {notification.body}
          </Typography>
        )}
        <Typography
          component="span"
          sx={{ display: 'block', fontSize: fontSize.label, color: 'text.secondary', mt: 0.5 }}
        >
          {category} · {formatDateTime(notification.createdAt)}
        </Typography>
      </Box>
    </Box>
  )

  return (
    <Box
      component="li"
      sx={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 1,
        py: 1.25,
        borderTop: 1,
        borderColor: 'divider',
      }}
    >
      <Box
        aria-hidden="true"
        sx={{
          width: 8,
          height: 8,
          mt: '7px',
          borderRadius: '50%',
          flex: 'none',
          bgcolor: unread ? 'primary.main' : 'transparent',
        }}
      />
      {target ? (
        <ButtonBase
          onClick={() => onOpen(notification, target)}
          aria-labelledby={titleId}
          aria-describedby={detailId}
          sx={{
            flex: 1,
            minWidth: 0,
            justifyContent: 'flex-start',
            borderRadius: 1,
            '&:hover .notification-title, &:focus-visible .notification-title': {
              textDecoration: 'underline',
            },
            '&.Mui-focusVisible': { outline: 2, outlineColor: 'primary.main', outlineOffset: 2 },
          }}
        >
          <Box className="notification-title" sx={{ minWidth: 0 }}>
            {text}
          </Box>
        </ButtonBase>
      ) : (
        <Box sx={{ flex: 1, minWidth: 0 }}>{text}</Box>
      )}
      <Stack direction="row" sx={{ flex: 'none', mt: -0.5 }}>
        {unread && (
          <Tooltip title="Als gelesen markieren">
            <IconButton
              size="small"
              aria-label="Als gelesen markieren"
              aria-describedby={titleId}
              onClick={() => onMarkRead(notification)}
            >
              <DoneIcon sx={{ fontSize: iconSize.md }} />
            </IconButton>
          </Tooltip>
        )}
        <Tooltip title="Löschen">
          <IconButton
            size="small"
            aria-label="Löschen"
            aria-describedby={titleId}
            onClick={() => onDelete(notification)}
          >
            <DeleteOutlinedIcon sx={{ fontSize: iconSize.md }} />
          </IconButton>
        </Tooltip>
      </Stack>
    </Box>
  )
}
