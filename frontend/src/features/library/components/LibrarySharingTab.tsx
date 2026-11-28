import Box from '@mui/material/Box'
import Stack from '@mui/material/Stack'
import type { LibraryListResponse, LibraryResponse } from '@/shared/api/types'
import { AssetAccessDerivationSection } from '@/features/asset'
import { AssetGrantsSection } from '@/features/asset'
import { AssetOwnerSection } from '@/features/asset'
import { LibraryServiceAccountsSection } from '@/features/external-access'
import DiagnosticsLockControl from './DiagnosticsLockControl'
import LibraryExternalAccessSection from './LibraryExternalAccessSection'

interface LibrarySharingTabProps {
  libraryId: string
  library: LibraryResponse | LibraryListResponse
  details: LibraryResponse | undefined
  privateLibrary: boolean
  canEdit: boolean
  externalAccessEnabled: boolean
  onTransferred: () => Promise<void>
  diagnosticsLockSaving: boolean
  diagnosticsLockError: string | null
  onToggleDiagnosticsLock: () => void
  onDismissDiagnosticsLockError: () => void
}

/**
 * The „Freigaben" area: owner, permissions, external access, service accounts, diagnostics lock,
 * derivation.
 */
export default function LibrarySharingTab({
  libraryId,
  library,
  details,
  privateLibrary,
  canEdit,
  externalAccessEnabled,
  onTransferred,
  diagnosticsLockSaving,
  diagnosticsLockError,
  onToggleDiagnosticsLock,
  onDismissDiagnosticsLockError,
}: LibrarySharingTabProps) {
  // Permissions and external access stand between the rows; without them the rows join.
  const sections = canEdit && !privateLibrary
  return (
    <>
      {/* Owner · permissions · external access · diagnostics lock · derivation; every section
           saves on its own. */}
      <Stack>
        <Box sx={{ mb: sections ? 4 : 0 }}>
          <AssetOwnerSection
            assetType="KNOWLEDGE_LIBRARY"
            assetId={libraryId}
            ownerType={library.ownerType}
            ownerName={library.ownerName}
            // Only the ownership holder may hand over; myRole is OWNER for a system administration.
            canTransfer={library.myRole === 'OWNER' && !privateLibrary}
            onTransferred={onTransferred}
          />
        </Box>

        {sections && <AssetGrantsSection assetType="KNOWLEDGE_LIBRARY" assetId={library.id} />}

        {/* The single values close the tab as rows under one line: external access, service
           accounts, diagnostics lock and derivation. */}
        <Box sx={{ borderTop: sections ? 1 : 0, borderColor: 'divider' }}>
          {sections && externalAccessEnabled && (
            <LibraryExternalAccessSection libraryId={libraryId} />
          )}
          {/* Service accounts need their own consent; the release above does not count. */}
          {sections && externalAccessEnabled && (
            <LibraryServiceAccountsSection libraryId={libraryId} />
          )}
          {/* Every reader sees the lock; only the responsible body gets the text action. */}
          {details && (
            <DiagnosticsLockControl
              locked={details.diagnosticsLocked ?? true}
              // Not myRole, which is OWNER for every system admin: this field follows the backend's
              // stricter holdsIndependentOwnerRole, so no button is offered that fails with 403.
              canToggle={details.diagnosticsLockToggleable ?? false}
              saving={diagnosticsLockSaving}
              error={diagnosticsLockError}
              onToggle={onToggleDiagnosticsLock}
              onDismissError={onDismissDiagnosticsLockError}
            />
          )}

          {!privateLibrary && (
            <AssetAccessDerivationSection assetType="KNOWLEDGE_LIBRARY" assetId={libraryId} />
          )}
        </Box>
      </Stack>
    </>
  )
}
