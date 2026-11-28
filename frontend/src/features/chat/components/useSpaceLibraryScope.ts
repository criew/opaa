import { useEffect, useMemo } from 'react'
import { useChatStore } from '../stores/chatStore'
import type { SearchScope } from '../stores/chatSettingsPersistence'
import { useSpaceStore } from '@/features/space'
import { spaceKnowledgeGap } from '@/features/space'
import type { SpaceLibrary } from './chatInputText'

/** One chip of the bar for a referenced library: known, still loading, or no longer available. */
export type LibraryChip =
  | { kind: 'known'; libraryId: string; library: SpaceLibrary }
  | { kind: 'loading'; libraryId: string }
  | { kind: 'missing'; libraryId: string }

/**
 * The libraries the chip bar may offer for the chat's space, the chips of the referenced ones,
 * and what the line under the input says while the space's associations are not known yet.
 */
export function useSpaceLibraryScope(scope: SearchScope, referencedLibraryIds: string[]) {
  // Offers what ChatService#effectiveLibraryScope allows: the space's knowledge libraries the
  // person may read. The spaceStore data is async and per space; isAssetAssociationsCurrent is
  // false until it describes chatSpaceId (loading, failed, or just switched).
  const chatSpaceId = useChatStore((s) => s.spaceId)
  const hasKnowledge = useSpaceStore((s) => s.hasKnowledge)
  const hasReadableKnowledge = useSpaceStore((s) => s.hasReadableKnowledge)
  const assetAssociations = useSpaceStore((s) => s.assetAssociations)
  const assetAssociationsSpaceId = useSpaceStore((s) => s.assetAssociationsSpaceId)
  const loadAssetAssociations = useSpaceStore((s) => s.loadAssetAssociations)
  const spaceRole = useSpaceStore(
    (s) => s.spaces.find((space) => space.id === chatSpaceId)?.userRole,
  )
  const isAssetAssociationsCurrent = assetAssociationsSpaceId === chatSpaceId
  const spaceLibraries = useMemo(
    (): SpaceLibrary[] =>
      isAssetAssociationsCurrent
        ? assetAssociations
            .filter((a) => a.assetType === 'KNOWLEDGE_LIBRARY')
            .map((a) => ({ id: a.assetId, name: a.name ?? '' }))
        : [],
    [assetAssociations, isAssetAssociationsCurrent],
  )
  const knowledgeGap =
    chatSpaceId && isAssetAssociationsCurrent
      ? spaceKnowledgeGap(hasKnowledge, hasReadableKnowledge)
      : null

  useEffect(() => {
    if (chatSpaceId) {
      void loadAssetAssociations(chatSpaceId)
    }
  }, [chatSpaceId, loadAssetAssociations])

  // One chip per referenced id, so a reference missing from the space's libraries stays visible.
  const libraryChips = useMemo(() => {
    if (scope !== 'libraries') return []
    return referencedLibraryIds.map((libraryId) => {
      const library = spaceLibraries.find((l) => l.id === libraryId)
      if (library) return { kind: 'known' as const, libraryId, library }
      if (!isAssetAssociationsCurrent) return { kind: 'loading' as const, libraryId }
      // Known, and still not found - no longer associated, no longer readable or deleted.
      // Removable like any other chip, so a stale reference does not get stuck in the bar.
      return { kind: 'missing' as const, libraryId }
    })
  }, [spaceLibraries, isAssetAssociationsCurrent, referencedLibraryIds, scope])

  // While the associations are unknown, the line under the input says so instead of a silent
  // @Space-Wissen promise.
  const scopeNotice =
    scope === 'all' && !isAssetAssociationsCurrent ? 'Suchbereich wird ermittelt …' : null

  return { chatSpaceId, spaceRole, spaceLibraries, knowledgeGap, libraryChips, scopeNotice }
}
