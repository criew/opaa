import { useState } from 'react'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import DownloadIcon from '@mui/icons-material/Download'
import { notify } from '@/shared/stores/notificationStore'
import { errorMessage } from '@/shared/utils/errorMessage'

interface DownloadOriginalButtonProps {
  /** Saves the original; a rejection is shown as a notification. */
  onDownload: () => void | Promise<void>
  size?: 'small' | 'medium'
}

/**
 * „Original herunterladen“ as an icon button, the same in every view that shows a document: the
 * preview dialogs' title bar and the Belegfenster. Disabled while a fetch for it runs.
 */
export default function DownloadOriginalButton({
  onDownload,
  size = 'medium',
}: DownloadOriginalButtonProps) {
  const [busy, setBusy] = useState(false)

  async function download() {
    setBusy(true)
    try {
      await onDownload()
    } catch (err) {
      notify(errorMessage(err, 'Das Original konnte nicht geladen werden.'), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Tooltip title="Original herunterladen">
      <span>
        <IconButton
          size={size}
          aria-label="Original herunterladen"
          loading={busy}
          onClick={() => void download()}
        >
          <DownloadIcon fontSize="small" />
        </IconButton>
      </span>
    </Tooltip>
  )
}
