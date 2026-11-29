import type { ChangeEvent } from 'react'
import { useRef } from 'react'
import IconButton from '@mui/material/IconButton'
import AttachFileIcon from '@mui/icons-material/AttachFile'
import { iconSize } from '@/shared/theme/tokens'
import { tourAnchor } from '@/shared/ui/a11y/tourAnchor'

interface AttachFilesButtonProps {
  disabled: boolean
  onFilesPicked: (e: ChangeEvent<HTMLInputElement>) => void
}

/** The paper clip of the chat input row; it opens the hidden file picker. */
export default function AttachFilesButton({ disabled, onFilesPicked }: AttachFilesButtonProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        hidden
        data-testid="chat-attachment-input"
        onChange={onFilesPicked}
      />
      <IconButton
        onClick={() => fileInputRef.current?.click()}
        disabled={disabled}
        aria-label="Dateien anhängen"
        {...tourAnchor('attach')}
        sx={{ alignSelf: 'flex-end', p: 1, color: 'text.secondary' }}
      >
        <AttachFileIcon sx={{ fontSize: iconSize.md }} />
      </IconButton>
    </>
  )
}
