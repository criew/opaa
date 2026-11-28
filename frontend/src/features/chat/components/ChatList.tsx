import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import Box from '@mui/material/Box'
import IconButton from '@mui/material/IconButton'
import List from '@mui/material/List'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import AddIcon from '@mui/icons-material/Add'
import PushPinIcon from '@mui/icons-material/PushPin'
import SearchIcon from '@mui/icons-material/Search'
import visuallyHidden from '@mui/utils/visuallyHidden'
import { useLocation, useNavigate } from 'react-router'
import type { ChatSummary } from '@/shared/api/types'
import type { ChatSearchHandover } from '../hooks/useChatSearch'
import { useChatListStore } from '../stores/chatListStore'
import { confirmAction } from '@/shared/stores/confirmStore'
import { notify } from '@/shared/stores/notificationStore'
import { useSpaceStore } from '@/features/space'
import CollapsibleSectionHead from '@/shared/ui/CollapsibleSectionHead'
import { useSectionCollapsed, useUiStore } from '@/shared/stores/uiStore'
import { chatTitle, splitChats } from './chatListSections'
import ChatListPaging from './ChatListPaging'
import ChatListRow from './ChatListRow'
import { RECENT_PAGE_SIZE } from '../stores/chatListStore'
import { iconSize } from '@/shared/theme/tokens'
import EmptyState from '@/shared/ui/states/EmptyState'
import LoadError from '@/shared/ui/states/LoadError'
import LoadingState from '@/shared/ui/states/LoadingState'
import { tourAnchor } from '@/shared/ui/a11y/tourAnchor'

interface ChatListProps {
  spaceId: string
  /** Rendered left of the plus and search buttons, in the same row (section head). */
  header?: ReactNode
  /**
   * The space column's groups (guidelines 5.13): "Angeheftet" and "Zuletzt verwendet" fold,
   * remembered in the browser, and each head counts its whole group.
   */
  collapsibleGroups?: boolean
}

/**
 * A person's chats in one space (ADR-0066): pinned first, then recently used in pages of
 * {@link RECENT_PAGE_SIZE}. The search over all chats sits behind the head row's button.
 */
export default function ChatList({ spaceId, header, collapsibleGroups = false }: ChatListProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const chats = useChatListStore((s) => s.chatsBySpaceId[spaceId])
  const isLoading = useChatListStore((s) => s.isLoading)
  const loadError = useChatListStore((s) => s.loadError)
  const loadChats = useChatListStore((s) => s.loadChats)
  const renameChat = useChatListStore((s) => s.renameChat)
  const deleteChatFromList = useChatListStore((s) => s.deleteChatFromList)
  const setChatPinned = useChatListStore((s) => s.setChatPinned)
  const setChatArchived = useChatListStore((s) => s.setChatArchived)
  // An archived space accepts no new chats: the plus button is disabled with a tooltip, not hidden.
  const isArchived = useSpaceStore((s) => s.spaces.find((space) => space.id === spaceId)?.archived)

  const [renamingChatId, setRenamingChatId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  // the open menu keeps its row's trigger visible, which otherwise shows on hover or focus only
  const [menuChatId, setMenuChatId] = useState<string | null>(null)
  // How many "Zuletzt verwendet" rows are revealed - held in the store so a remount (layout
  // switch between desktop and mobile drawer) keeps them; another space starts at one page.
  const revealedRecent = useChatListStore((s) => s.revealedRecent)
  const setRevealedRecent = useChatListStore((s) => s.setRevealedRecent)
  const recentShown = revealedRecent.spaceId === spaceId ? revealedRecent.count : RECENT_PAGE_SIZE
  const setRecentShown = (count: number) => setRevealedRecent(spaceId, count)
  const chatPathPrefix = `/spaces/${spaceId}/chats/`
  const activeChatId = location.pathname.startsWith(chatPathPrefix)
    ? location.pathname.slice(chatPathPrefix.length)
    : null
  // Set whenever the open chat changes or the list mounts; consumed once its row is rendered.
  const scrollToActiveRef = useRef(true)
  const groupIdPrefix = useId()
  const pinnedCollapsed = useSectionCollapsed('chats.pinned') && collapsibleGroups
  const recentCollapsed = useSectionCollapsed('chats.recent') && collapsibleGroups
  const toggleSidebarSection = useUiStore((s) => s.toggleSidebarSection)
  // Pinning moves a row into another group, which remounts it; focus follows it there.
  const refocusMovedChatIdRef = useRef<string | null>(null)
  // While its pin request is in flight, a row the rollback moves back takes lost focus along.
  const pinFocusChatIdRef = useRef<string | null>(null)
  const searchButtonRef = useRef<HTMLButtonElement>(null)
  // Revealing the last page unmounts the "… weitere" button under the pointer, so focus
  // moves to the first row that just appeared - and the live region says how many did.
  const [revealStatus, setRevealStatus] = useState('')
  const refocusRevealedChatIdRef = useRef<string | null>(null)
  const rowButtonRefs = useRef<Map<string, HTMLElement> | null>(null)
  // The actions button is unmounted in rename mode, so the id to refocus waits in a ref until it
  // is back. A blur commit does not refocus.
  const refocusChatIdRef = useRef<string | null>(null)
  const actionButtonRefs = useRef<Map<string, HTMLButtonElement> | null>(null)

  function getActionButtonRefs() {
    actionButtonRefs.current ??= new Map()
    return actionButtonRefs.current
  }

  function getRowButtonRefs() {
    rowButtonRefs.current ??= new Map()
    return rowButtonRefs.current
  }

  useEffect(() => {
    const chatId = refocusRevealedChatIdRef.current
    if (chatId === null) return
    refocusRevealedChatIdRef.current = null
    rowButtonRefs.current?.get(chatId)?.focus()
  }, [recentShown])

  useEffect(() => {
    if (renamingChatId !== null) return
    const chatId = refocusChatIdRef.current
    if (chatId === null) return
    refocusChatIdRef.current = null
    actionButtonRefs.current?.get(chatId)?.focus()
  }, [renamingChatId])

  useEffect(() => {
    const chatId = refocusMovedChatIdRef.current
    if (chatId !== null) {
      refocusMovedChatIdRef.current = null
      actionButtonRefs.current?.get(chatId)?.focus()
      return
    }
    const pinChatId = pinFocusChatIdRef.current
    const focusLost = document.activeElement === null || document.activeElement === document.body
    if (pinChatId !== null && focusLost) actionButtonRefs.current?.get(pinChatId)?.focus()
  }, [chats])

  useEffect(() => {
    if (chats === undefined) {
      void loadChats(spaceId)
    }
  }, [spaceId, chats, loadChats])

  // An open chat beyond the revealed pages - after a remount, or opened by link - is revealed,
  // once per open chat and mount, so "Weniger" still folds the list back afterwards.
  const revealedForChatRef = useRef<string | null>(null)
  useEffect(() => {
    if (activeChatId === null || chats === undefined) return
    if (revealedForChatRef.current === activeChatId) return
    revealedForChatRef.current = activeChatId
    const index = splitChats(chats).recent.findIndex((chat) => chat.id === activeChatId)
    if (index < recentShown) return
    setRevealedRecent(spaceId, Math.ceil((index + 1) / RECENT_PAGE_SIZE) * RECENT_PAGE_SIZE)
  }, [activeChatId, chats, recentShown, spaceId, setRevealedRecent])

  useEffect(() => {
    scrollToActiveRef.current = true
  }, [activeChatId])

  // Brings the open chat's row into the list's visible part once it is rendered - a remounted
  // list starts scrolled to the top, where a chat far down would not be seen as selected.
  useEffect(() => {
    if (!scrollToActiveRef.current || activeChatId === null) return
    const row = rowButtonRefs.current?.get(activeChatId)
    if (!row) return
    scrollToActiveRef.current = false
    row.scrollIntoView?.({ block: 'nearest' })
  })

  // Only the first sent message creates a chat (chatStore#sendMessage); an unused one is never
  // persisted.
  function handleNewChat() {
    navigate(`/spaces/${spaceId}/chats/new`)
  }

  function startRename(chat: ChatSummary) {
    setRenamingChatId(chat.id)
    setRenameValue(chat.title ?? '')
  }

  async function commitRename(chatId: string) {
    const title = renameValue.trim()
    setRenamingChatId(null)
    if (!title) return
    if (!(await renameChat(spaceId, chatId, title))) {
      reportActionFailure('Der Chat konnte nicht umbenannt werden.')
    }
  }

  function handlePin(chat: ChatSummary, pinned: boolean) {
    // A folded target group would not render the moved row, and its focus would fall to the body;
    // it opens instead, so focus and sight follow the row.
    if (pinned ? pinnedCollapsed : recentCollapsed) {
      toggleSidebarSection(pinned ? 'chats.pinned' : 'chats.recent')
    }
    refocusMovedChatIdRef.current = chat.id
    pinFocusChatIdRef.current = chat.id
    void setChatPinned(spaceId, chat.id, pinned)
      .then((held) => {
        if (!held && useChatListStore.getState().error) {
          reportActionFailure(
            pinned
              ? 'Der Chat konnte nicht angeheftet werden.'
              : 'Der Chat konnte nicht gelöst werden.',
          )
        }
      })
      .finally(() => {
        // Deferred past the render of a rollback, whose effect still needs the id.
        setTimeout(() => {
          if (pinFocusChatIdRef.current === chat.id) pinFocusChatIdRef.current = null
        }, 0)
      })
  }

  /**
   * Reveals the next page of "Zuletzt verwendet". Focus goes to the first row that appears: the
   * click that reveals the last page unmounts the button it came from, and focus would otherwise
   * fall to the page body.
   */
  function revealMore() {
    const recent = splitChats(chats ?? []).recent
    const shown = Math.max(recentShown, RECENT_PAGE_SIZE)
    const next = Math.min(recent.length, shown + RECENT_PAGE_SIZE)
    const added = next - shown
    if (added <= 0) return
    refocusRevealedChatIdRef.current = recent[shown]?.id ?? null
    setRecentShown(next)
    setRevealStatus(added === 1 ? '1 weiterer Chat angezeigt' : `${added} weitere Chats angezeigt`)
  }

  function showFewer() {
    setRecentShown(RECENT_PAGE_SIZE)
    setRevealStatus(`Wieder ${RECENT_PAGE_SIZE} Chats angezeigt`)
  }

  /** The chats the list currently renders, in visual order. */
  function shownChats(): ChatSummary[] {
    const sections = splitChats(chats ?? [])
    return [
      ...sections.pinned,
      ...sections.recent.slice(0, Math.max(recentShown, RECENT_PAGE_SIZE)),
    ]
  }

  /** The chat shown next to `chatId` in the list, where focus goes once that row is gone. */
  function neighbourOf(chatId: string): string | null {
    const shown = shownChats()
    const index = shown.findIndex((chat) => chat.id === chatId)
    return (shown[index + 1] ?? shown[index - 1])?.id ?? null
  }

  /** A failed action on the list is a notice of its own; the list and its load state stay. */
  function reportActionFailure(fallback: string) {
    notify(useChatListStore.getState().takeError() ?? fallback, 'error')
  }

  async function handleArchive(chat: ChatSummary) {
    const neighbour = neighbourOf(chat.id)
    const archived = await setChatArchived(spaceId, chat.id, true)
    if (!archived) {
      reportActionFailure('Der Chat konnte nicht archiviert werden.')
      actionButtonRefs.current?.get(chat.id)?.focus()
      return
    }
    notify(`Chat „${chatTitle(chat)}“ archiviert`, 'success')
    const next = neighbour ? actionButtonRefs.current?.get(neighbour) : undefined
    if (next) next.focus()
    else searchButtonRef.current?.focus()
  }

  async function handleDelete(chat: ChatSummary) {
    const confirmed = await confirmAction({
      question: `„${chatTitle(chat)}“ löschen?`,
      consequence: 'Alle Nachrichten, Notizen und Anhänge des Chats werden gelöscht.',
      confirmLabel: 'Löschen',
      tone: 'danger',
    })
    if (!confirmed) return
    if (!(await deleteChatFromList(spaceId, chat.id))) {
      reportActionFailure('Der Chat konnte nicht gelöscht werden.')
      return
    }
    if (location.pathname === `/spaces/${spaceId}/chats/${chat.id}`) {
      navigate(`/spaces/${spaceId}/chats/new`, { replace: true })
    }
  }

  function renderChatRow(chat: ChatSummary) {
    const active = location.pathname === `/spaces/${spaceId}/chats/${chat.id}`
    const isRenaming = renamingChatId === chat.id
    return (
      <ChatListRow
        key={chat.id}
        chat={chat}
        active={active}
        isRenaming={isRenaming}
        menuOpen={menuChatId === chat.id}
        renameValue={renameValue}
        onRenameValueChange={setRenameValue}
        onRenameEnter={() => {
          refocusChatIdRef.current = chat.id
          void commitRename(chat.id)
        }}
        onRenameEscape={() => {
          refocusChatIdRef.current = chat.id
          setRenamingChatId(null)
        }}
        onRenameBlur={() => void commitRename(chat.id)}
        onOpen={() => navigate(`/spaces/${spaceId}/chats/${chat.id}`)}
        onMenuOpenChange={(open) => setMenuChatId(open ? chat.id : null)}
        onStartRename={() => startRename(chat)}
        onPin={() => handlePin(chat, !chat.pinnedAt)}
        onArchive={() => void handleArchive(chat)}
        onDelete={() => void handleDelete(chat)}
        actionRef={(el) => {
          if (el) getActionButtonRefs().set(chat.id, el)
          else getActionButtonRefs().delete(chat.id)
        }}
        rowRef={(el) => {
          if (el) getRowButtonRefs().set(chat.id, el)
          else getRowButtonRefs().delete(chat.id)
        }}
      />
    )
  }

  function renderSection(
    key: 'pinned' | 'recent',
    label: string,
    rows: ChatSummary[],
    total: number,
    footer?: ReactNode,
  ) {
    const headingId = `${groupIdPrefix}-${key}`
    // The pin stands once at the head of its group, never on each row; the label states it.
    const icon = key === 'pinned' && (
      <PushPinIcon aria-hidden sx={{ fontSize: iconSize.xs, flexShrink: 0, opacity: 0.7 }} />
    )
    if (collapsibleGroups) {
      const collapsed = key === 'pinned' ? pinnedCollapsed : recentCollapsed
      return (
        <Box key={key} sx={{ mt: 0.75 }}>
          <CollapsibleSectionHead
            sectionKey={`chats.${key}`}
            label={label}
            count={total}
            controls={`${headingId}-region`}
            icon={icon}
            id={headingId}
          />
          <Box id={`${headingId}-region`} hidden={collapsed}>
            {!collapsed && rows.length > 0 && (
              <List id={`${headingId}-list`} aria-labelledby={headingId} sx={{ px: 0, py: 0 }}>
                {rows.map((chat) => renderChatRow(chat))}
              </List>
            )}
            {!collapsed && footer}
          </Box>
        </Box>
      )
    }
    return (
      <Box key={key} sx={{ mt: 0.75 }}>
        <Typography
          component="h3"
          variant="overline"
          id={headingId}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 0.5,
            color: 'text.secondary',
            lineHeight: 1.8,
            px: 1,
          }}
        >
          {icon}
          {label}
        </Typography>
        {rows.length > 0 && (
          <List id={`${headingId}-list`} aria-labelledby={headingId} sx={{ px: 0, py: 0 }}>
            {rows.map((chat) => renderChatRow(chat))}
          </List>
        )}
      </Box>
    )
  }

  function renderChats(allChats: ChatSummary[]) {
    const { pinned, recent } = splitChats(allChats)
    const shown = Math.max(recentShown, RECENT_PAGE_SIZE)
    const remaining = recent.length - shown
    const paging = (remaining > 0 || shown > RECENT_PAGE_SIZE) && (
      <ChatListPaging
        more={remaining > 0 ? Math.min(remaining, RECENT_PAGE_SIZE) : 0}
        canShowFewer={shown > RECENT_PAGE_SIZE}
        onMore={revealMore}
        onFewer={showFewer}
      />
    )
    return (
      <>
        {pinned.length > 0 && renderSection('pinned', 'Angeheftet', pinned, pinned.length)}
        {recent.length > 0 &&
          renderSection(
            'recent',
            'Zuletzt verwendet',
            recent.slice(0, shown),
            recent.length,
            // Folded with its group, so the paging buttons never stand under a closed head.
            collapsibleGroups ? paging : undefined,
          )}
        <Box role="status" sx={visuallyHidden}>
          {revealStatus}
        </Box>
        {!collapsibleGroups && paging}
      </>
    )
  }

  return (
    <Box>
      {/* Section head and the actions share one baseline row. */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pb: 0.5 }}>
        {header ?? <span />}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
          {/* Guidelines 5.13: the same plus and search pair as the head "Spaces". */}
          <Tooltip
            title={
              isArchived
                ? 'Dieser Space ist archiviert und nimmt keine neuen Chats mehr an'
                : 'Neuer Chat'
            }
          >
            <span>
              <IconButton
                size="small"
                aria-label="Neuer Chat"
                {...tourAnchor('new-chat')}
                onClick={handleNewChat}
                disabled={Boolean(isArchived)}
                sx={{ p: 0.5, borderRadius: '4px' }}
              >
                <AddIcon sx={{ fontSize: iconSize.sm }} />
              </IconButton>
            </span>
          </Tooltip>
          {/* The chat search covers titles and message texts of every chat, the archived ones
              included - the empty term it opens with lists them all, so this is also the way to
              "alle Chats". The empty handover puts the cursor into the page's search field. */}
          <Tooltip title="Chats durchsuchen">
            <IconButton
              ref={searchButtonRef}
              size="small"
              aria-label="Chats durchsuchen"
              onClick={() => {
                const handover: ChatSearchHandover = { chatSearchTerm: '' }
                navigate(`/spaces/${spaceId}/chats`, { state: handover })
              }}
              sx={{ p: 0.5, borderRadius: '4px' }}
            >
              <SearchIcon sx={{ fontSize: iconSize.sm }} />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {chats === undefined && isLoading ? (
        <LoadingState shape="lines" count={4} />
      ) : (chats === undefined || chats.length === 0) && loadError ? (
        // Failed and empty never stand together: without a list there is only the notice.
        <LoadError
          dense
          message="Chats konnten nicht geladen werden."
          onRetry={() => void loadChats(spaceId)}
        />
      ) : (
        <>
          {!chats || chats.length === 0 ? (
            <EmptyState message="Noch keine aktiven Chats in diesem Space." />
          ) : (
            renderChats(chats)
          )}
        </>
      )}
    </Box>
  )
}
