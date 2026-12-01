import { useId, useMemo, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import ListItemButton from '@mui/material/ListItemButton'
import ListItemText from '@mui/material/ListItemText'
import TextField from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useTheme } from '@mui/material/styles'
import AddIcon from '@mui/icons-material/Add'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import SearchIcon from '@mui/icons-material/Search'
import { Link as RouterLink } from 'react-router'
import type { SpaceListResponse } from '@/shared/api/types'
import CollapsibleSectionHead from '@/shared/ui/CollapsibleSectionHead'
import { useSectionCollapsed } from '@/shared/stores/uiStore'
import { darkRoles, fontSize, iconSize, lightRoles } from '@/shared/theme/tokens'
import { SPACE_SEARCH_HANDOVER, spacesByRecentUse, useRecentSpaceIds } from '@/features/space'
import LoadingState from '@/shared/ui/states/LoadingState'
import {
  LIST_PAGING_BUTTON_SX,
  labelWithHiddenRest,
  revealMoreLabel,
} from '@/shared/ui/list/listPaging'
import RowMenu from '@/shared/ui/RowMenu'
import { rowActionsOnHoverSx } from '@/shared/ui/list/rowActionsOnHover'
import {
  SPACE_NAME_FIELD_LABEL,
  SPACE_NAME_MAX_LENGTH,
  spaceMenuItems,
  useSpaceRename,
} from './spaceRowActions'

/** How many spaces the column shows as rows until „… weitere“ reveals the rest. */
export const SPACE_ROW_COUNT = 5

const SPACES_NOUN = { one: 'Space', many: 'Spaces' }

interface SidebarSpaceListProps {
  spaces: SpaceListResponse[]
  activeSpaceId: string | null
  isLoading: boolean
}

/** A row leads into an empty chat of its space; an archived space accepts none, so its overview. */
function spaceTarget(space: SpaceListResponse): string {
  return space.archived ? `/spaces/${space.id}` : `/spaces/${space.id}/chats/new`
}

/**
 * The spaces of the fixed column (guidelines 5.13): up to {@link SPACE_ROW_COUNT} rows by recent
 * use, „… weitere“ reveals the rest; the active one always included and visible when folded.
 * Each row carries the „⋯“ of {@link spaceMenuItems}, shown on hover or focus like the chat rows.
 */
export default function SidebarSpaceList({
  spaces,
  activeSpaceId,
  isLoading,
}: SidebarSpaceListProps) {
  const regionId = useId()
  const listId = useId()
  const headingId = useId()
  const collapsed = useSectionCollapsed('spaces')
  const recentSpaceIds = useRecentSpaceIds()
  // The whole list is revealed until „Weniger“ or a change of the active space, by a row, the search
  // or a link elsewhere, folds it back to the recent rows.
  const [revealed, setRevealed] = useState(false)
  const [revealedFor, setRevealedFor] = useState(activeSpaceId)
  if (revealedFor !== activeSpaceId) {
    setRevealedFor(activeSpaceId)
    setRevealed(false)
  }
  const roles = useTheme().palette.mode === 'light' ? lightRoles : darkRoles
  const rename = useSpaceRename()
  // the open menu keeps its row's trigger visible, which otherwise shows on hover or focus only
  const [menuSpaceId, setMenuSpaceId] = useState<string | null>(null)

  // An archived space only fills a row when it was used recently; the revealed list holds them all.
  const candidates = useMemo(
    () => spaces.filter((space) => !space.archived || recentSpaceIds.includes(space.id)),
    [spaces, recentSpaceIds],
  )

  const rows = useMemo(() => {
    const picked = revealed
      ? candidates
      : spacesByRecentUse(candidates, recentSpaceIds, SPACE_ROW_COUNT)
    const active = spaces.find((space) => space.id === activeSpaceId)
    const withActive =
      !active || picked.some((space) => space.id === active.id)
        ? picked
        : [...picked.slice(0, SPACE_ROW_COUNT - 1), active]
    // Use picks the rows, a stable order shows them: a clicked row must not jump under the pointer.
    return [...withActive].sort(
      (a, b) => Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name, 'de'),
    )
  }, [spaces, candidates, recentSpaceIds, activeSpaceId, revealed])

  const activeRow = rows.find((space) => space.id === activeSpaceId)
  // The head counts the rows of the revealed list, so „… weitere“ adds up to it.
  const count = candidates.length
  const hiddenCount = Math.max(0, count - SPACE_ROW_COUNT)

  /** The initial in its small frame, accent on the active space. */
  function renderInitial(space: SpaceListResponse, active: boolean) {
    return (
      <Box
        aria-hidden
        sx={{
          width: 20,
          height: 20,
          flexShrink: 0,
          borderRadius: '4px',
          border: 1,
          borderColor: active ? 'primary.main' : roles.borderStrong,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: fontSize.label,
          fontWeight: 600,
          color: active ? 'primary.main' : 'text.secondary',
        }}
      >
        {space.name.trim().charAt(0).toUpperCase()}
      </Box>
    )
  }

  function renderRow(space: SpaceListResponse) {
    const active = space.id === activeSpaceId
    const items = spaceMenuItems(space, () => rename.start(space))
    const renaming = rename.renamingId === space.id
    const hasMenu = items.length > 0 && !renaming
    if (renaming) {
      return (
        <ListItem key={space.id} disablePadding sx={{ mb: 0.25 }}>
          {/* The row's own box and padding, as the chat rows keep theirs around the field; not
              the row's link, which must hold no input. */}
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              width: '100%',
              // the field is about as tall as the row's padded text, so the rows below stay put
              py: 0,
              px: 1,
              border: 1,
              borderColor: 'transparent',
              borderRadius: '6px',
            }}
          >
            {renderInitial(space, active)}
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
              onKeyDown={rename.keyDown(space)}
              onBlur={() => rename.blur(space)}
            />
          </Box>
        </ListItem>
      )
    }
    return (
      <ListItem
        key={space.id}
        disablePadding
        secondaryAction={
          hasMenu && (
            <RowMenu
              name={space.name}
              dense
              items={items}
              triggerRef={rename.triggerRef(space.id)}
              onOpenChange={(open) => setMenuSpaceId(open ? space.id : null)}
            />
          )
        }
        sx={[
          {
            mb: 0.25,
            '& .MuiListItemSecondaryAction-root': { right: 4 },
            // Room for „⋯“, so a long name ends before it; MUI's own 48px is too wide.
            '& > .MuiListItemButton-root': { pr: hasMenu ? 4.5 : 1 },
          },
          rowActionsOnHoverSx(menuSpaceId === space.id),
        ]}
      >
        <ListItemButton
          component={RouterLink}
          to={spaceTarget(space)}
          aria-current={active ? 'true' : undefined}
          sx={{
            borderRadius: '6px',
            py: 0.5,
            px: 1,
            gap: 1,
            // The active row is the raised card of guidelines 2.3, like the active entry of a
            // global area's column; the others keep a transparent frame so nothing shifts.
            border: 1,
            borderColor: active ? roles.borderStrong : 'transparent',
            bgcolor: active ? roles.bg1 : 'transparent',
            '&:hover': { bgcolor: roles.bg1 },
          }}
        >
          {renderInitial(space, active)}
          <ListItemText
            primary={space.name}
            slotProps={{
              primary: {
                noWrap: true,
                variant: 'body2',
                sx: { fontWeight: active ? 500 : 400 },
              },
            }}
          />
          {space.archived && (
            <Typography
              component="span"
              sx={{ fontSize: fontSize.label, color: 'text.secondary', flexShrink: 0 }}
            >
              archiviert
            </Typography>
          )}
        </ListItemButton>
      </ListItem>
    )
  }

  return (
    <Box>
      <CollapsibleSectionHead
        sectionKey="spaces"
        label="Spaces"
        count={count}
        controls={regionId}
        component="h2"
        id={headingId}
        actions={
          <>
            <Tooltip title="Neuer Space">
              <IconButton
                component={RouterLink}
                to="/spaces/new"
                size="small"
                aria-label="Neuer Space"
                sx={{ p: 0.5, borderRadius: '4px' }}
              >
                <AddIcon sx={{ fontSize: iconSize.sm }} />
              </IconButton>
            </Tooltip>
            <Tooltip title="Alle Spaces anzeigen und durchsuchen">
              <IconButton
                component={RouterLink}
                to="/spaces"
                state={SPACE_SEARCH_HANDOVER}
                size="small"
                aria-label="Alle Spaces anzeigen und durchsuchen"
                sx={{ p: 0.5, borderRadius: '4px' }}
              >
                <SearchIcon sx={{ fontSize: iconSize.sm }} />
              </IconButton>
            </Tooltip>
          </>
        }
      />
      <Box id={regionId} hidden={collapsed}>
        {isLoading && spaces.length === 0 ? (
          <LoadingState shape="lines" count={3} />
        ) : (
          !collapsed &&
          rows.length > 0 && (
            <>
              <List id={listId} aria-labelledby={headingId} sx={{ py: 0 }}>
                {rows.map(renderRow)}
              </List>
              {hiddenCount > 0 && (
                <Button
                  variant="text"
                  size="small"
                  aria-expanded={revealed}
                  aria-controls={listId}
                  onClick={() => setRevealed((current) => !current)}
                  endIcon={
                    revealed ? <ExpandLessIcon aria-hidden /> : <ExpandMoreIcon aria-hidden />
                  }
                  sx={{ ...LIST_PAGING_BUTTON_SX, ml: 0.25, mt: 0.25 }}
                >
                  {revealed
                    ? labelWithHiddenRest('Weniger', 'anzeigen')
                    : revealMoreLabel(hiddenCount, SPACES_NOUN)}
                </Button>
              )}
            </>
          )
        )}
      </Box>
      {/* Folded, the active space stays as context - outside the folded region. */}
      {collapsed && activeRow && (
        <List aria-labelledby={headingId} sx={{ py: 0 }}>
          {renderRow(activeRow)}
        </List>
      )}
    </Box>
  )
}
