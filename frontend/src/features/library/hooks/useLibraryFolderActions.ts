import { useState } from 'react'
import type { LibraryFolderListItem } from '@/shared/api/types'
import { getLibraryFolder } from '../api/libraryApi'
import { confirmAction } from '@/shared/stores/confirmStore'
import { useDocumentStore } from '../stores/documentStore'

/**
 * Folder management of an UPLOAD library: the open folder dialog, and creating, renaming and
 * deleting. A failed create or rename rejects so the dialog shows the conflict; a failed delete
 * surfaces via documentStore.folderError.
 */
export function useLibraryFolderActions(
  libraryId: string,
  folderIdParam: string | null,
  onDocumentsChanged: () => void,
) {
  const createFolder = useDocumentStore((s) => s.createFolder)
  const renameFolder = useDocumentStore((s) => s.renameFolder)
  const removeFolder = useDocumentStore((s) => s.removeFolder)

  const [newFolderDialogOpen, setNewFolderDialogOpen] = useState(false)
  const [renameFolderTarget, setRenameFolderTarget] = useState<LibraryFolderListItem | null>(null)

  async function handleCreateFolder(name: string) {
    // The parent comes from the URL's folder param, so a click before the deep-linked folder has
    // loaded cannot create at the root.
    await createFolder(libraryId, name, folderIdParam)
  }

  async function handleRenameFolder(folder: LibraryFolderListItem, name: string) {
    await renameFolder(libraryId, folder.id, name)
  }

  async function handleDeleteFolder(folder: LibraryFolderListItem) {
    // Re-fetched before confirming, so the confirmation names the current recursive count.
    let documentCount = folder.documentCount
    try {
      const current = await getLibraryFolder(libraryId, folder.id)
      documentCount = current.documentCount
    } catch {
      // Falls back to the (possibly stale) count already shown in the row above.
    }
    const confirmed = await confirmAction({
      question: `„${folder.name}“ löschen?`,
      consequence:
        documentCount > 0
          ? `Der Ordner wird mit ${documentCount} ${
              documentCount === 1 ? 'Dokument' : 'Dokumenten'
            } darin gelöscht.`
          : 'Der leere Ordner wird gelöscht.',
      confirmLabel: 'Löschen',
      tone: 'danger',
    })
    if (!confirmed) return
    try {
      await removeFolder(libraryId, folder.id)
      onDocumentsChanged()
    } catch {
      // The error message is already shown via documentStore.folderError.
    }
  }

  return {
    newFolderDialogOpen,
    setNewFolderDialogOpen,
    renameFolderTarget,
    setRenameFolderTarget,
    handleCreateFolder,
    handleRenameFolder,
    handleDeleteFolder,
  }
}

export type LibraryFolderActions = ReturnType<typeof useLibraryFolderActions>
