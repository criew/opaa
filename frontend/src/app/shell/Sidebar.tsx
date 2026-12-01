import { useEffect, useMemo, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Divider from '@mui/material/Divider'
import ListItemText from '@mui/material/ListItemText'
import ListSubheader from '@mui/material/ListSubheader'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useTheme } from '@mui/material/styles'
import AddIcon from '@mui/icons-material/Add'
import CheckIcon from '@mui/icons-material/Check'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { useNavigate, useParams } from 'react-router'
import { ChatList } from '@/features/chat'
import { useChatStore } from '@/features/chat'
import { useSpaceStore } from '@/features/space'
import { SIDEBAR_DEFAULT_WIDTH, useUiStore } from '@/shared/stores/uiStore'
import SidebarResizeHandle from './SidebarResizeHandle'
import SidebarSpaceList from './SidebarSpaceList'
import {
  SPACE_NAME_FIELD_LABEL,
  SPACE_NAME_MAX_LENGTH,
  spaceMenuItems,
  useSpaceRename,
} from './spaceRowActions'
import RowMenu from '@/shared/ui/RowMenu'
import {
  lastUsedSpace,
  rememberSpaceUse,
  SPACE_SEARCH_HANDOVER,
  spacesByRecentUse,
  useRecentSpaceIds,
} from '@/features/space'
import {
  darkRoles,
  fontFamily,
  fontSize,
  iconSize,
  lightRoles,
  shadow,
} from '@/shared/theme/tokens'
import { spaceMembershipLabel } from '@/features/asset'
import MetaBadge from '@/shared/ui/MetaBadge'
import LoadingState from '@/shared/ui/states/LoadingState'
import { tourAnchor } from '@/shared/ui/a11y/tourAnchor'

const SIDEBAR_WIDTH = SIDEBAR_DEFAULT_WIDTH

export { SIDEBAR_WIDTH }

/**
 * The space column (guidelines 5.13), purely space-scoped: spaces on top, the active space's chats
 * below as the scrolling area; global items live on the {@link GlobalRail}. Space rows on the
 * desktop ({@link SidebarSpaceList}), the space switcher menu in the drawer below `md`.
 */
export default function Sidebar({ resizable = false }: { resizable?: boolean }) {
  const navigate = useNavigate()
  const { spaceId: routeSpaceId } = useParams<{ spaceId?: string }>()
  const chatSpaceId = useChatStore((s) => s.spaceId)
  const spaces = useSpaceStore((s) => s.spaces)
  const isLoadingSpaces = useSpaceStore((s) => s.isLoadingList)
  const loadSpaces = useSpaceStore((s) => s.loadSpaces)
  const [spaceMenuAnchor, setSpaceMenuAnchor] = useState<HTMLElement | null>(null)
  const sidebarWidth = useUiStore((s) => s.sidebarWidth)
  const columnWidth = resizable ? sidebarWidth : SIDEBAR_WIDTH

  // The same muted surface as the global areas' secondary column; bg2 has no palette slot, so the
  // role is read directly, as GlobalAreaLayout does.
  const appMode = useTheme().palette.mode
  const roles = appMode === 'light' ? lightRoles : darkRoles

  useEffect(() => {
    if (spaces.length === 0) {
      void loadSpaces()
    }
  }, [loadSpaces, spaces.length])

  const recentSpaceIds = useRecentSpaceIds()

  // The chats follow the route's :spaceId; without one they stay with the space last active, else
  // the default (or first) space.
  const defaultSpace = spaces.find((space) => space.isDefault) ?? spaces[0]
  const activeChatSpaceId =
    routeSpaceId ??
    lastUsedSpace(spaces, recentSpaceIds)?.id ??
    chatSpaceId ??
    defaultSpace?.id ??
    null
  const activeSpace = spaces.find((space) => space.id === activeChatSpaceId)

  // Only a space the route names is remembered, not the fallback, or the personal space would
  // show as recently used after any page without a space context.
  useEffect(() => {
    if (routeSpaceId) rememberSpaceUse(routeSpaceId)
  }, [routeSpaceId])

  // The menu shows only recently used spaces, so „Alle Spaces anzeigen“ and „Neuer Space“ stay
  // visible. The order is state, so a space opened via „Alle Spaces“ appears without a reload.
  const menuSpaces = useMemo(
    () => spacesByRecentUse(spaces, recentSpaceIds),
    [spaces, recentSpaceIds],
  )

  // The drawer has no space rows: the „⋯“ of the active space sits beside the switcher, which
  // gives way to the name field while the space is renamed.
  const rename = useSpaceRename()
  const activeSpaceItems = activeSpace
    ? spaceMenuItems(activeSpace, () => rename.start(activeSpace))
    : []
  const renamingActive = activeSpace !== undefined && rename.renamingId === activeSpace.id

  const closeSpaceMenu = () => setSpaceMenuAnchor(null)

  // Starts where the folding group heads' labels start, after their chevron.
  const chatsHeading = (
    <Typography component="h2" variant="overline" sx={{ color: 'text.secondary', pl: 3 }}>
      Chats
    </Typography>
  )

  return (
    <Box
      component="aside"
      aria-label="Space-Bereich"
      sx={{
        width: columnWidth,
        // A wide stored column must not crowd out the chat on a narrow window.
        maxWidth: resizable ? '45vw' : undefined,
        position: 'relative',
        // In the mobile drawer the column shares 92vw with the rail and must give way; on desktop
        // it keeps the width the person dragged it to.
        flexShrink: { xs: 1, md: 0 },
        minWidth: 0,
        height: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: roles.bg2,
        color: 'text.primary',
        borderLeft: 1,
        borderRight: 1,
        // Like GlobalAreaLayout's column: the edge is one step stronger than a standard rule.
        borderColor: roles.borderStrong,
      }}
    >
      {resizable ? (
        <>
          {/* Fixed on top: at most just under half the column, scrolling in itself only when its
              rows need more; the chats below are what normally scrolls. */}
          <Box
            component="nav"
            aria-label="Spaces"
            {...tourAnchor('spaces')}
            sx={{ px: 1.5, pt: 1.5, pb: 1, flexShrink: 0, maxHeight: '45%', overflowY: 'auto' }}
          >
            <SidebarSpaceList
              spaces={spaces}
              activeSpaceId={activeChatSpaceId}
              isLoading={isLoadingSpaces}
            />
          </Box>
          <Divider />
        </>
      ) : (
        <Box sx={{ px: 2, pt: 2, pb: 1.5, display: 'flex', alignItems: 'center', gap: 0.5 }}>
          {renamingActive && activeSpace ? (
            <TextField
              // Appears only after the person chose „Umbenennen“.
              // eslint-disable-next-line jsx-a11y-x/no-autofocus
              autoFocus
              size="small"
              fullWidth
              value={rename.value}
              slotProps={{
                htmlInput: {
                  'aria-label': SPACE_NAME_FIELD_LABEL,
                  maxLength: SPACE_NAME_MAX_LENGTH,
                },
              }}
              onChange={(event) => rename.setValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  rename.enter(activeSpace)
                } else if (event.key === 'Escape') {
                  event.preventDefault()
                  rename.escape(activeSpace)
                }
              }}
              onBlur={() => rename.blur(activeSpace)}
            />
          ) : (
            <Button
              fullWidth
              onClick={(event) => setSpaceMenuAnchor(event.currentTarget)}
              aria-haspopup="menu"
              aria-expanded={spaceMenuAnchor ? 'true' : undefined}
              sx={{
                justifyContent: 'space-between',
                textAlign: 'left',
                px: 1.5,
                py: 1.25,
                borderRadius: '10px',
                border: 1,
                // The switcher is the raised card on the muted column - page ground, framed one
                // step stronger, exactly like the active entry of a global area's column.
                borderColor: roles.borderStrong,
                bgcolor: roles.bg1,
                color: 'text.primary',
              }}
              endIcon={<ExpandMoreIcon sx={{ opacity: 0.8 }} />}
            >
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="overline"
                  component="span"
                  sx={{ display: 'block', lineHeight: 1.4, color: 'text.disabled' }}
                >
                  Space
                </Typography>
                <Typography
                  component="span"
                  noWrap
                  sx={{ display: 'block', fontSize: fontSize.text, fontWeight: 500 }}
                >
                  {activeSpace?.name ??
                    (isLoadingSpaces ? <LoadingState shape="inline" /> : 'Kein Space verfügbar')}
                </Typography>
              </Box>
            </Button>
          )}
          {activeSpace && activeSpaceItems.length > 0 && !renamingActive && (
            <RowMenu
              name={activeSpace.name}
              items={activeSpaceItems}
              triggerRef={rename.triggerRef(activeSpace.id)}
              triggerSx={{ flexShrink: 0, borderRadius: '6px', mr: 0 }}
            />
          )}
          <Menu
            anchorEl={spaceMenuAnchor}
            open={Boolean(spaceMenuAnchor)}
            onClose={closeSpaceMenu}
            slotProps={{
              paper: { sx: { width: columnWidth - 32, boxShadow: shadow.overlay } },
              list: { sx: { py: 0.5 } },
            }}
          >
            <ListSubheader
              sx={{
                bgcolor: 'transparent',
                lineHeight: 2.6,
                borderBottom: 1,
                borderColor: 'divider',
                mb: 0.5,
                fontFamily: fontFamily.mono,
                fontSize: fontSize.label,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
              }}
            >
              Zuletzt genutzt
            </ListSubheader>
            {isLoadingSpaces && spaces.length === 0 && (
              <Box sx={{ px: 2, py: 1 }}>
                <LoadingState shape="lines" count={3} />
              </Box>
            )}
            {menuSpaces.map((space) => (
              <MenuItem
                key={space.id}
                selected={space.id === activeChatSpaceId}
                onClick={() => {
                  closeSpaceMenu()
                  // Picking a space opens an empty chat in it; an archived space accepts no new
                  // chats and opens its overview.
                  navigate(space.archived ? `/spaces/${space.id}` : `/spaces/${space.id}/chats/new`)
                }}
              >
                <ListItemText
                  primary={space.name}
                  secondary={spaceMembershipLabel(space.memberships)}
                  slotProps={{
                    primary: {
                      noWrap: true,
                      sx: { fontWeight: space.id === activeChatSpaceId ? 500 : 400 },
                    },
                  }}
                />
                {space.archived && (
                  <Box component="span" sx={{ ml: 1 }}>
                    <MetaBadge>Archiviert</MetaBadge>
                  </Box>
                )}
                {space.id === activeChatSpaceId && (
                  <CheckIcon sx={{ ml: 1, fontSize: iconSize.sm, color: 'primary.main' }} />
                )}
              </MenuItem>
            ))}
            <Divider sx={{ my: 0.5 }} />
            <MenuItem
              onClick={() => {
                closeSpaceMenu()
                navigate('/spaces', { state: SPACE_SEARCH_HANDOVER })
              }}
              sx={{ fontSize: fontSize.meta, color: 'text.secondary' }}
            >
              Alle Spaces anzeigen
            </MenuItem>
            <Divider sx={{ my: 0.5 }} />
            <MenuItem
              onClick={() => {
                closeSpaceMenu()
                navigate('/spaces/new')
              }}
              sx={{ fontWeight: 500, color: 'primary.main' }}
            >
              <AddIcon sx={{ fontSize: iconSize.sm, mr: 1 }} />
              Neuer Space
            </MenuItem>
          </Menu>
        </Box>
      )}

      {/* position: 'relative' makes this scroll container the containing block of ChatList's
          visually hidden live region (position: absolute). Otherwise that region sits at its
          static position below an expanded list, escapes the clip and stretches the page past
          the viewport - the browser then scrolls the whole shell. */}
      <Box
        component="nav"
        aria-label="Chats"
        {...tourAnchor('chats')}
        sx={{
          px: resizable ? 1.5 : 2,
          pt: resizable ? 1 : 0,
          pb: 1,
          flexGrow: 1,
          minHeight: 0,
          overflowY: 'auto',
          position: 'relative',
        }}
      >
        {activeChatSpaceId ? (
          <Box sx={{ mt: 0.5 }}>
            <ChatList spaceId={activeChatSpaceId} header={chatsHeading} collapsibleGroups />
          </Box>
        ) : (
          <>
            {chatsHeading}
            <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>
              Kein Space verfügbar.
            </Typography>
          </>
        )}
      </Box>

      {resizable && <SidebarResizeHandle />}
    </Box>
  )
}
