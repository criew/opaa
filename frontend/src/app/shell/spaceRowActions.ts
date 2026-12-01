import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { SpaceListResponse } from '@/shared/api/types'
import { spaceSettingsRoute } from '@/shared/routes'
import { notify } from '@/shared/stores/notificationStore'
import type { RowMenuItem } from '@/shared/ui/RowMenu'
import { useSpaceStore } from '@/features/space'

/** The accessible name of the title field while a space is renamed in place. */
export const SPACE_NAME_FIELD_LABEL = 'Name des Space'

/** The longest name the server accepts (`SpaceUpdateRequest.name`). */
export const SPACE_NAME_MAX_LENGTH = 255

/**
 * The „⋯“ entries of a space in the column, only what the person may do: settings for every
 * member (read-only below administrator), renaming for an administrator of a space that is not
 * archived. Empty for a space without a role of its own, which then shows no menu at all.
 */
export function spaceMenuItems(space: SpaceListResponse, onRename: () => void): RowMenuItem[] {
  if (!space.userRole) return []
  return [
    ...(space.userRole === 'ADMIN' && !space.archived
      ? [{ label: 'Umbenennen', onClick: onRename }]
      : []),
    { label: 'Einstellungen', to: spaceSettingsRoute(space.id) },
  ]
}

/**
 * Renaming a space in place, as a chat is renamed in its row: Enter saves, Escape discards, both
 * hand the focus back to the row's „⋯“; leaving the field saves without moving the focus. An
 * empty or unchanged name saves nothing.
 */
export function useSpaceRename() {
  const renameSpace = useSpaceStore((s) => s.renameSpace)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [value, setValue] = useState('')
  const triggers = useRef(new Map<string, HTMLButtonElement>())
  const refocusId = useRef<string | null>(null)

  // The trigger is unmounted while its row holds the field; focus waits until it is back.
  useEffect(() => {
    if (renamingId !== null) return
    const spaceId = refocusId.current
    if (spaceId === null) return
    refocusId.current = null
    triggers.current.get(spaceId)?.focus()
  }, [renamingId])

  function start(space: SpaceListResponse) {
    setRenamingId(space.id)
    setValue(space.name)
  }

  function commit(space: SpaceListResponse) {
    if (renamingId !== space.id) return
    const name = value.trim()
    setRenamingId(null)
    if (name === '' || name === space.name) return
    void renameSpace(space.id, name, space.description ?? null).then((error) => {
      if (error) notify(error, 'error')
    })
  }

  return {
    renamingId,
    value,
    setValue,
    start,
    /** Registers the row's „⋯“ trigger, the target of the focus after Enter or Escape. */
    triggerRef: (spaceId: string) => (element: HTMLButtonElement | null) => {
      if (element) triggers.current.set(spaceId, element)
      else triggers.current.delete(spaceId)
    },
    /**
     * Enter saves, Escape discards. Escape goes no further: a drawer around the column would
     * otherwise close on it and take the focus along.
     */
    keyDown: (space: SpaceListResponse) => (event: KeyboardEvent) => {
      if (event.key === 'Enter') {
        event.preventDefault()
        refocusId.current = space.id
        commit(space)
      } else if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        refocusId.current = space.id
        setRenamingId(null)
      }
    },
    blur: commit,
  }
}
