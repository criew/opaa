import ListItem from '@mui/material/ListItem'
import ListItemButton from '@mui/material/ListItemButton'
import ListItemText from '@mui/material/ListItemText'
import TextField from '@mui/material/TextField'
import type { ChatSummary } from '@/shared/api/types'
import RowMenu from '@/shared/ui/RowMenu'
import { chatTitle } from './chatListSections'
import { exportChat } from './exportChat'

interface ChatListRowProps {
  chat: ChatSummary
  active: boolean
  isRenaming: boolean
  /** The open menu keeps its row's trigger visible, which otherwise shows on hover or focus only. */
  menuOpen: boolean
  renameValue: string
  onRenameValueChange: (value: string) => void
  /** Enter in the title field: commit, and focus returns to the row's actions. */
  onRenameEnter: () => void
  /** Escape in the title field: discard, and focus returns to the row's actions. */
  onRenameEscape: () => void
  /** Leaving the title field commits without moving the focus. */
  onRenameBlur: () => void
  onOpen: () => void
  onMenuOpenChange: (open: boolean) => void
  onStartRename: () => void
  onPin: () => void
  onArchive: () => void
  onDelete: () => void
  actionRef: (el: HTMLButtonElement | null) => void
  rowRef: (el: HTMLElement | null) => void
}

/** One chat of the list: its title, or the title field while renamed, and the „⋯“ menu. */
export default function ChatListRow({
  chat,
  active,
  isRenaming,
  menuOpen,
  renameValue,
  onRenameValueChange,
  onRenameEnter,
  onRenameEscape,
  onRenameBlur,
  onOpen,
  onMenuOpenChange,
  onStartRename,
  onPin,
  onArchive,
  onDelete,
  actionRef,
  rowRef,
}: ChatListRowProps) {
  return (
    <ListItem
      data-testid={`chat-entry-${chat.id}`}
      disablePadding
      // The design keeps chat rows quiet - the actions only surface on hover or
      // keyboard focus. They stay in the tab order either way.
      sx={{
        '& .MuiListItemSecondaryAction-root': {
          opacity: menuOpen ? 1 : 0,
          transition: 'opacity 120ms',
        },
        '&:hover .MuiListItemSecondaryAction-root, &:focus-within .MuiListItemSecondaryAction-root':
          { opacity: 1 },
      }}
      secondaryAction={
        !isRenaming && (
          // One quiet three-dot trigger per row, the actions live in a
          // light dropdown.
          <RowMenu
            name={chatTitle(chat)}
            dense
            triggerRef={actionRef}
            onOpenChange={onMenuOpenChange}
            items={[
              { label: 'Umbenennen', onClick: onStartRename },
              {
                label: chat.pinnedAt ? 'Lösen' : 'Anheften',
                onClick: onPin,
              },
              {
                label: 'Archivieren',
                onClick: onArchive,
              },
              {
                label: 'Exportieren als Markdown',
                onClick: () => void exportChat(chat, 'markdown'),
              },
              {
                label: 'Exportieren als PDF',
                onClick: () => void exportChat(chat, 'pdf'),
              },
              {
                label: 'Löschen',
                onClick: onDelete,
                danger: true,
              },
            ]}
          />
        )
      }
    >
      <ListItemButton
        selected={active}
        ref={rowRef}
        onClick={isRenaming ? undefined : onOpen}
        sx={{ borderRadius: '6px', mb: 0.25, pr: 5.5, py: 0.5 }}
      >
        {isRenaming ? (
          <TextField
            // Appears only after the user chose "Umbenennen".
            // eslint-disable-next-line jsx-a11y-x/no-autofocus
            autoFocus
            size="small"
            fullWidth
            value={renameValue}
            slotProps={{ htmlInput: { 'aria-label': 'Chat-Titel' } }}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onRenameValueChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                onRenameEnter()
              } else if (e.key === 'Escape') {
                e.preventDefault()
                onRenameEscape()
              }
            }}
            onBlur={onRenameBlur}
          />
        ) : (
          <ListItemText
            primary={chatTitle(chat)}
            slotProps={{ primary: { noWrap: true, variant: 'body2' } }}
          />
        )}
      </ListItemButton>
    </ListItem>
  )
}
