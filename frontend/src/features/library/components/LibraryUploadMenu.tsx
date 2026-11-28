import { useState } from 'react'
import Button from '@mui/material/Button'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import type { DocumentUpload } from '../hooks/useDocumentUpload'

interface LibraryUploadMenuProps {
  upload: DocumentUpload
}

/** „Hochladen“ in the head of an upload library: files or a folder, through the hidden inputs. */
export default function LibraryUploadMenu({ upload }: LibraryUploadMenuProps) {
  const [uploadMenu, setUploadMenu] = useState<HTMLElement | null>(null)
  return (
    <>
      <Button
        variant="outlined"
        size="small"
        aria-haspopup="menu"
        onClick={(event) => setUploadMenu(event.currentTarget)}
        disabled={upload.isUploading}
      >
        {upload.isUploading ? 'Wird hochgeladen …' : 'Hochladen'}
      </Button>
      <Menu
        anchorEl={uploadMenu}
        open={uploadMenu !== null}
        onClose={() => setUploadMenu(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <MenuItem
          onClick={() => {
            setUploadMenu(null)
            upload.fileInputRef.current?.click()
          }}
        >
          Dateien auswählen …
        </MenuItem>
        <MenuItem
          onClick={() => {
            setUploadMenu(null)
            upload.folderInputRef.current?.click()
          }}
        >
          Ordner auswählen …
        </MenuItem>
      </Menu>
    </>
  )
}
