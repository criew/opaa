import type { AssetRole } from '@/shared/api/types'
import { formatDateTime } from '@/shared/utils/formatDate'

export function canEditLibrary(role: AssetRole | undefined): boolean {
  return role === 'MANAGER' || role === 'OWNER'
}

export function canDeleteLibrary(role: AssetRole | undefined): boolean {
  return role === 'OWNER'
}

// ADR-0018, Entscheidung 2: from EDITOR on, like uploading and deleting documents.
export function canManageDocuments(role: AssetRole | undefined): boolean {
  return role === 'EDITOR' || role === 'MANAGER' || role === 'OWNER'
}

export function formatIndexedAt(indexedAt: string | null | undefined): string {
  return formatDateTime(indexedAt)
}

/** The page's areas; the active one is shareable via the "tab" search param (URL as state). */
export type LibraryDetailTab = 'dokumente' | 'quelle' | 'metadaten' | 'freigaben' | 'zuordnungen'

/**
 * The area named by `?tab=`. Only the source area (not for UPLOAD) and the metadata area (when
 * metadata is off, ADR-0044) can be missing; an unknown or retired value falls back to the
 * documents.
 */
export function resolveTab(
  requested: string | null,
  hasSourceTab: boolean,
  hasMetadataTab: boolean,
): LibraryDetailTab {
  switch (requested) {
    case 'quelle':
      return hasSourceTab ? 'quelle' : 'dokumente'
    case 'metadaten':
      return hasMetadataTab ? 'metadaten' : 'dokumente'
    case 'freigaben':
      return 'freigaben'
    case 'zuordnungen':
      return 'zuordnungen'
    default:
      return 'dokumente'
  }
}
