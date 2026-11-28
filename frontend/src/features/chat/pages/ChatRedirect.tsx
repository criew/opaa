import { useEffect } from 'react'
import Box from '@mui/material/Box'
import Stack from '@mui/material/Stack'
import { useNavigate } from 'react-router'
import { useSpaceStore } from '@/features/space'
import { usePageTitle } from '@/shared/hooks/usePageTitle'
import { lastUsedSpace } from '@/features/space'
import EmptyState from '@/shared/ui/states/EmptyState'
import LoadError from '@/shared/ui/states/LoadError'
import LoadingState from '@/shared/ui/states/LoadingState'
import { fieldWidth } from '@/shared/theme/tokens'

/**
 * Resolves `/chat` to an empty new chat in the space last used, never to an existing one. The
 * remembered space counts only if this session's space list contains it, otherwise the personal
 * space; a failing or empty list yields a message with a retry action.
 */
export default function ChatRedirect() {
  usePageTitle('Chat')
  const navigate = useNavigate()
  const spaces = useSpaceStore((s) => s.spaces)
  const isLoadingSpaces = useSpaceStore((s) => s.isLoadingList)
  const spacesError = useSpaceStore((s) => s.error)
  const loadSpaces = useSpaceStore((s) => s.loadSpaces)

  useEffect(() => {
    if (spaces.length === 0) {
      void loadSpaces()
    }
  }, [spaces.length, loadSpaces])

  const defaultSpace = spaces.find((space) => space.isDefault) ?? spaces[0]
  // An archived space takes no new chat (ChatService rejects the create), so it is not an entry
  // point either - the personal space is.
  const remembered = lastUsedSpace(spaces.filter((space) => !space.archived))
  const entrySpace = remembered ?? defaultSpace

  useEffect(() => {
    if (!entrySpace) return
    navigate(`/spaces/${entrySpace.id}/chats/new`, { replace: true })
  }, [entrySpace, navigate])

  if (isLoadingSpaces && spaces.length === 0) {
    return (
      <Box sx={{ flexGrow: 1, p: { xs: 2.5, md: 5 } }}>
        <LoadingState shape="detail" count={4} />
      </Box>
    )
  }

  if (!defaultSpace) {
    return (
      <Box sx={{ flexGrow: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Stack
          spacing={2}
          sx={{ alignItems: 'center', textAlign: 'center', maxWidth: fieldWidth.medium }}
        >
          {spacesError ? (
            <LoadError
              message="Spaces konnten nicht geladen werden."
              detail={spacesError}
              onRetry={() => void loadSpaces()}
            />
          ) : (
            <EmptyState message="Kein Arbeitsraum verfügbar." />
          )}
        </Stack>
      </Box>
    )
  }

  return null
}
