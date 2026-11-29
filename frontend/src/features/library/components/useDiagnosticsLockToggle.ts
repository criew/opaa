import { useState } from 'react'
import type { LibraryResponse } from '@/shared/api/types'
import { errorMessage } from '@/shared/utils/errorMessage'
import { useLibraryStore } from '../stores/libraryStore'

/**
 * Switches a library's diagnostics lock. The endpoint takes the desired end state, always the
 * opposite of the rendered one; a failure stays as a message until dismissed or retried.
 */
export function useDiagnosticsLockToggle(
  libraryId: string | undefined,
  details: LibraryResponse | undefined,
) {
  const setLibraryDiagnosticsLock = useLibraryStore((s) => s.setLibraryDiagnosticsLock)
  const [diagnosticsLockError, setDiagnosticsLockError] = useState<string | null>(null)
  const [diagnosticsLockSaving, setDiagnosticsLockSaving] = useState(false)

  async function toggleDiagnosticsLock() {
    if (!libraryId || !details) return
    setDiagnosticsLockError(null)
    setDiagnosticsLockSaving(true)
    try {
      await setLibraryDiagnosticsLock(libraryId, !details.diagnosticsLocked)
    } catch (err) {
      setDiagnosticsLockError(errorMessage(err, 'Diagnosesperre konnte nicht geändert werden'))
    } finally {
      setDiagnosticsLockSaving(false)
    }
  }

  return {
    diagnosticsLockError,
    diagnosticsLockSaving,
    toggleDiagnosticsLock,
    dismissDiagnosticsLockError: () => setDiagnosticsLockError(null),
  }
}
