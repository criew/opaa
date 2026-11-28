import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { confluenceSettingsOf } from '../utils/confluenceSource'
import { sourceRegistration } from '../components/sources/registry'
import { useAuthStore } from '@/shared/session/authStore'
import { useLibraryStore } from '../stores/libraryStore'
import { useIndexingStore } from '../stores/indexingStore'
import { assetRoleLabel } from '@/shared/utils/labels'
import { documentSourceTypeShortLabel } from '../components/sources/sourceLabels'
import { AssetDetailHeader } from '@/features/asset'
import { responsibleParty } from '@/features/asset'
import { ErasingMark, PrivateMark } from '@/features/asset'
import { useMyPrivateStorage } from '../components/useMyPrivateStorage'
import { useAssetCatalogEntry } from '@/features/asset'
import { AssetSpacesSection } from '@/features/asset'
import LibraryDocumentsSection from '../components/LibraryDocumentsSection'
import LibrarySourceSection from '../components/LibrarySourceSection'
import { useFeatureEnabled } from '@/shared/session/useFeatureEnabled'
import MetaBadge from '@/shared/ui/MetaBadge'
import { successionAwareMessage } from '@/features/succession'
import {
  canDeleteLibrary,
  canEditLibrary,
  canManageDocuments,
  resolveTab,
} from '../components/libraryDetailAccess'
import type { LibraryDetailTab } from '../components/libraryDetailAccess'
import { useLibraryDeletion } from '../components/useLibraryDeletion'
import { useDiagnosticsLockToggle } from '../components/useDiagnosticsLockToggle'
import LibraryStateLink from '../components/LibraryStateLink'
import { libraryState, runWord } from '../components/libraryState'
import LibraryNextSteps from '../components/LibraryNextSteps'
import LibraryQuotaNotice from '../components/LibraryQuotaNotice'
import { useNextSteps } from '../components/nextSteps'
import { contentWidth } from '@/shared/theme/tokens'
import { useDocumentUpload } from '../hooks/useDocumentUpload'
import { useDocumentStore } from '../stores/documentStore'
import LibraryUploadInputs from '../components/LibraryUploadInputs'
import LibraryUploadMenu from '../components/LibraryUploadMenu'
import LibraryHeaderFigures from '../components/LibraryHeaderFigures'
import { lastRunOf, runFromStatus } from '../components/libraryRunStatus'
import { useLibraryRunTracking } from '../components/useLibraryRunTracking'
import LibraryDetailTabBar from '../components/LibraryDetailTabBar'
import LibraryMetadataTab from '../components/LibraryMetadataTab'
import LibrarySharingTab from '../components/LibrarySharingTab'
import { formatNumber } from '@/shared/utils/formatDate'
import LoadError from '@/shared/ui/states/LoadError'
import LoadingState from '@/shared/ui/states/LoadingState'

export default function LibraryDetailPage() {
  const { libraryId } = useParams()
  const isSystemAdmin = useAuthStore((s) => s.user?.systemRole === 'SYSTEM_ADMIN')

  const listEntry = useLibraryStore((s) => s.libraries.find((l) => l.id === libraryId))
  const details = useLibraryStore((s) => (libraryId ? s.libraryDetails[libraryId] : undefined))
  const loadLibraries = useLibraryStore((s) => s.loadLibraries)
  const loadLibraryDetails = useLibraryStore((s) => s.loadLibraryDetails)
  const updateExistingLibrary = useLibraryStore((s) => s.updateExistingLibrary)
  const storeError = useLibraryStore((s) => s.error)

  const [localError, setLocalError] = useState<string | null>(null)
  const [searchParams] = useSearchParams()
  const catalog = useAssetCatalogEntry('KNOWLEDGE_LIBRARY', libraryId ?? '')
  const [associationsVersion, setAssociationsVersion] = useState(0)

  useEffect(() => {
    // The list entry may be missing when the page was opened directly (e.g. a bookmark).
    if (!listEntry) {
      void loadLibraries()
    }
  }, [listEntry, loadLibraries])

  useEffect(() => {
    if (!libraryId) return
    void loadLibraryDetails(libraryId)
  }, [libraryId, loadLibraryDetails])

  const library = details ?? listEntry
  const diagnosticsLock = useDiagnosticsLockToggle(libraryId, details)
  // Only its owner ever reads a private library: no rights, transfer, external access or cap.
  const privateLibrary = Boolean(library?.privateLibrary)
  // A private library marked for erasure runs no more and takes in nothing; nothing is changed.
  const erasureRequestedAt = details?.erasureRequestedAt ?? null
  const erasing = erasureRequestedAt != null
  const roleGrantsEdit = canEditLibrary(library?.myRole)
  const roleGrantsDelete = canDeleteLibrary(library?.myRole)
  const canEdit = roleGrantsEdit || isSystemAdmin
  const canDelete = roleGrantsDelete || isSystemAdmin
  const isAdministrativeOverride = isSystemAdmin && !roleGrantsEdit
  // The list holds only what the caller may read: a system administrator without a grant may open
  // the page but cannot associate the library anywhere.
  const mayUseInSpace = (!isSystemAdmin || listEntry !== undefined) && !erasing
  const canTrigger = canManageDocuments(library?.myRole) || isSystemAdmin
  const mayChange = canEdit && !erasing
  const mayManageDocuments = canTrigger && !erasing
  const { erasureNoticeRef, eraseBusy, handleErase, handleDelete } = useLibraryDeletion({
    libraryId,
    library,
    details,
    erasing,
    setLocalError,
  })
  const ownsPrivateLibrary = privateLibrary && library?.myRole === 'OWNER'
  const [storageRefreshToken, setStorageRefreshToken] = useState(0)
  const privateStorage = useMyPrivateStorage(ownsPrivateLibrary, storageRefreshToken)

  // Connector-only concerns (polling, triggers) hang off the details' sourceType.
  const connectorSourceType = details && details.sourceType !== 'UPLOAD' ? details.sourceType : null
  const connectorConfiguration = sourceRegistration(connectorSourceType)?.configuration ?? null

  // Every role sees every area; only UPLOAD has no source area. The list entry decides while the
  // details are missing, so a failed details load keeps the area and explains itself there.
  const knownSourceType = details?.sourceType ?? listEntry?.sourceType
  const showSourceTab = knownSourceType != null && knownSourceType !== 'UPLOAD'
  const showMetadataTab = useFeatureEnabled('metadata')
  const externalAccessEnabled = useFeatureEnabled('externalAccess')

  const activeTab: LibraryDetailTab = resolveTab(
    searchParams.get('tab'),
    showSourceTab,
    showMetadataTab,
  )

  const triggerIndexing = useIndexingStore((s) => s.triggerIndexing)
  const retryStatusPolling = useIndexingStore((s) => s.retryStatusPolling)
  // The run history answers from MANAGER on only; below, the head reads the polled status.
  const mayReadRuns = canEdit
  const { run, runs, isRunning, running, documentsRefreshToken } = useLibraryRunTracking({
    libraryId,
    connectorSourceType,
    mayReadRuns,
    setStorageRefreshToken,
  })

  const isUploadLibrary = details?.sourceType === 'UPLOAD'
  const uploadQuotaRejected = useDocumentStore((s) =>
    s.uploadErrors.some((message) => /kontingent/i.test(message)),
  )
  // Failed rows counted by the documents area (readable from VIEWER on); undefined while counting.
  const statusCounts = useDocumentStore((s) =>
    libraryId ? s.statusCountsByLibrary[libraryId] : undefined,
  )
  const failedDocuments = statusCounts?.FAILED ?? null
  const upload = useDocumentUpload(libraryId ?? '', mayManageDocuments, () => {
    if (libraryId) void loadLibraryDetails(libraryId)
  })

  /** The area's own address; other URL state (folder, Pflege-Anker filter) survives the change. */
  function tabSearch(tab: LibraryDetailTab): string {
    const next = new URLSearchParams(searchParams)
    if (tab === 'dokumente') next.delete('tab')
    else next.set('tab', tab)
    const query = next.toString()
    return query ? `?${query}` : ''
  }

  /** The PUT replaces name and description as a whole. */
  async function saveLibrary(fields: { name: string; description: string | null | undefined }) {
    if (!libraryId) return
    await updateExistingLibrary(libraryId, {
      name: fields.name.trim(),
      description: fields.description?.trim() || undefined,
      // Deliberately no source configuration field set: the backend leaves the stored
      // configuration unchanged as long as none of the sourcePath/sourceUrl/
      // sourceCredentials fields is present in the request (ADR-0018). The source
      // configuration itself is edited in the rows of the Reiter „Quelle“.
    })
  }

  /** After a change of ownership: list and detail anew, so that name and role are right again. */
  async function reloadLibrary() {
    if (!libraryId) return
    await Promise.all([loadLibraries(), loadLibraryDetails(libraryId)])
  }

  /** Name and description from the head; a rejection is rethrown for the head's editor. */
  async function saveHeadline(nextName: string, nextDescription: string) {
    if (!library) return
    try {
      await saveLibrary({ name: nextName, description: nextDescription })
    } catch (err) {
      throw new Error(successionAwareMessage(err, 'Aktualisierung fehlgeschlagen'), { cause: err })
    }
  }

  // Connected only once a run has read the source and the newest did not fail at the connection.
  const newestWord = runs[0]
    ? runWord(runs[0], connectorConfiguration?.setup?.signsIn ?? true)
    : null
  const [fieldsVersion, setFieldsVersion] = useState(0)
  const nextSteps = useNextSteps({
    libraryId: libraryId ?? '',
    sourceType: details?.sourceType ?? null,
    justCreated: searchParams.get('justCreated') === '1',
    mayChange,
    documentCount: library?.documentCount ?? 0,
    spaceCount: catalog.entry?.spaceCount,
    pushSecretSet: Boolean(details?.pushSecretSet),
    sourceConnected:
      !details?.sourceBlock &&
      runs.some((entry) => entry.status === 'COMPLETED') &&
      newestWord !== 'Anmeldung abgelehnt' &&
      newestWord !== 'Nicht erreichbar' &&
      newestWord !== 'Zustimmung abgelaufen',
    metadataEnabled: showMetadataTab,
    fieldsVersion,
  })

  if (!libraryId) {
    return (
      <Box sx={{ flexGrow: 1, p: { xs: 2.5, md: 5 } }}>
        <Alert severity="error">Keine Bibliothek angegeben.</Alert>
      </Box>
    )
  }

  if (!library) {
    return (
      <Box sx={{ flexGrow: 1, p: { xs: 2.5, md: 5 } }}>
        {storeError ? (
          <LoadError
            message="Die Bibliothek konnte nicht geladen werden."
            detail={storeError}
            onRetry={() => void reloadLibrary()}
          />
        ) : (
          <LoadingState shape="detail" count={4} />
        )}
      </Box>
    )
  }

  const fullSync =
    connectorSourceType && mayManageDocuments && connectorConfiguration?.fullSyncRhythm
      ? () => void triggerIndexing(libraryId, connectorSourceType, 'FULL')
      : undefined

  const state = libraryState({
    library: { ...library, ...details },
    documentCount: library.documentCount ?? 0,
    erasureRequestedAt,
    succession: details?.succession ?? library.succession,
    newestRun: mayReadRuns ? (runs[0] ?? null) : runFromStatus(run, listEntry?.lastIndexedAt),
    lastRun: mayReadRuns || run.status !== 'IDLE' ? null : lastRunOf(listEntry),
    connectionProfileRemoved: details?.connectionProfileRemoved,
    runningPercent: running ? running.percent : null,
    runningUnknown: Boolean(connectorSourceType && isRunning && run.statusUnknown),
    uploadQuotaRejected,
    failedDocuments,
    signsIn: connectorConfiguration?.setup?.signsIn ?? true,
    canSeeSource: canEdit,
  })

  const tabs: Array<{ value: LibraryDetailTab; label: string }> = [
    { value: 'dokumente', label: 'Dokumente' },
    ...(showSourceTab ? ([{ value: 'quelle', label: 'Quelle' }] as const) : []),
    ...(showMetadataTab ? ([{ value: 'metadaten', label: 'Metadaten' }] as const) : []),
    { value: 'freigaben', label: 'Freigaben' },
    { value: 'zuordnungen', label: 'Zuordnungen' },
  ]

  function associationsChanged() {
    catalog.reload()
    setAssociationsVersion((version) => version + 1)
  }

  return (
    <Box sx={{ flexGrow: 1, p: { xs: 2, md: 5 }, overflowY: 'auto' }}>
      {/* One column for head, tabs and content, the width of wizard and editing. */}
      <Box sx={{ maxWidth: contentWidth.detail }}>
        <AssetDetailHeader
          assetType="KNOWLEDGE_LIBRARY"
          assetId={libraryId}
          name={library.name}
          description={library.description}
          isPublic={library.reach.allAccounts}
          badges={
            <>
              {privateLibrary && <PrivateMark />}
              {erasing && <ErasingMark />}
              {/* The catalog tile's short form (guidelines 5.5), so the chips keep one line. */}
              {details && <MetaBadge>{documentSourceTypeShortLabel(details.sourceType)}</MetaBadge>}
              <MetaBadge>{assetRoleLabel(library.myRole)}</MetaBadge>
            </>
          }
          administrative={isAdministrativeOverride}
          headline={{
            idPrefix: 'library-detail',
            nameLabel: 'Name der Bibliothek',
            editLabel: 'Name und Beschreibung ändern',
            canEdit: mayChange,
            onSave: saveHeadline,
          }}
          extent={`${formatNumber(library.documentCount ?? 0)} ${
            (library.documentCount ?? 0) === 1 ? 'Dokument' : 'Dokumente'
          }`}
          // Storage figures reach MANAGER and above only; a full quota is the state, not a figure.
          figures={
            <LibraryHeaderFigures
              storageUsedBytes={details?.storageUsedBytes}
              storageQuotaBytes={details?.storageQuotaBytes}
              privateStorage={privateStorage}
            />
          }
          spaceCount={catalog.entry?.spaceCount}
          spaceHref={tabSearch('zuordnungen')}
          responsible={responsibleParty({
            ownerType: library.ownerType,
            ownerLabel: library.ownerName,
            succession: details?.succession ?? library.succession,
          })}
          responsibleHref={tabSearch('freigaben')}
          status={
            // An uncounted upload library shows no word yet, so „Hochgeladen“ cannot flip later.
            isUploadLibrary && statusCounts === undefined && state.word === 'Hochgeladen' ? null : (
              <LibraryStateLink
                state={state}
                focusRef={erasureNoticeRef}
                onRetry={
                  isRunning && run.statusUnknown ? () => retryStatusPolling(libraryId) : undefined
                }
              />
            )
          }
          // Who may start a run without the Reiter „Quelle“ finds both run actions here.
          menuItems={
            connectorSourceType && mayManageDocuments && !canEdit
              ? [
                  {
                    label: 'Jetzt indizieren',
                    onClick: () => void triggerIndexing(libraryId, connectorSourceType),
                    disabled: isRunning,
                  },
                  ...(fullSync
                    ? [{ label: 'Vollabgleich starten', onClick: fullSync, disabled: isRunning }]
                    : []),
                ]
              : undefined
          }
          favorite={catalog.entry?.favorite}
          onFavoriteChange={catalog.setFavorite}
          onDelete={
            !canDelete || erasing
              ? undefined
              : privateLibrary
                ? () => void handleErase()
                : () => void handleDelete()
          }
          deleteLabel={privateLibrary ? 'Sofort löschen' : undefined}
          deleteDisabled={eraseBusy}
          actions={
            // A connector library's „Jetzt indizieren" lives in the Reiter „Quelle" (or the „⋯").
            isUploadLibrary && mayManageDocuments ? (
              <LibraryUploadMenu upload={upload} />
            ) : undefined
          }
        />
        {isUploadLibrary && mayManageDocuments && <LibraryUploadInputs upload={upload} />}

        {localError && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setLocalError(null)}>
            {localError}
          </Alert>
        )}
        {/* A failed details load with a cached list entry leaves the areas empty; this explains it
          and offers the reload. */}
        {!details && storeError && (
          <Box sx={{ mb: 2 }}>
            <LoadError
              message="Die Angaben zu dieser Bibliothek konnten nicht geladen werden."
              onRetry={() => void loadLibraryDetails(libraryId)}
            />
          </Box>
        )}

        <LibraryQuotaNotice
          usedBytes={details?.storageUsedBytes}
          quotaBytes={details?.storageQuotaBytes}
          privateLibrary={privateLibrary}
        />

        <LibraryDetailTabBar activeTab={activeTab} tabs={tabs} tabSearch={tabSearch} />

        <LibraryNextSteps steps={nextSteps.steps} onDismiss={nextSteps.dismiss} />

        {/* Every area stays mounted, so polling, uploads and loaded protocols keep living. */}
        <Box
          role="tabpanel"
          id="library-tabpanel-dokumente"
          aria-labelledby="library-tab-dokumente"
          hidden={activeTab !== 'dokumente'}
        >
          {details && (
            <LibraryDocumentsSection
              // Remounts on library change so local state starts fresh; the prefix keeps the key
              // distinct from the page's other keyed sections.
              key={`documents-${libraryId}`}
              libraryId={libraryId}
              sourceType={details.sourceType}
              canManage={mayManageDocuments}
              upload={upload}
              refreshToken={documentsRefreshToken}
              confluenceSpaces={confluenceSettingsOf(details).spaces}
              // The header's document count comes from the library itself, so reload it.
              onDocumentsChanged={() => void loadLibraryDetails(libraryId)}
            />
          )}
        </Box>

        {showSourceTab && (
          <Box
            role="tabpanel"
            id="library-tabpanel-quelle"
            aria-labelledby="library-tab-quelle"
            hidden={activeTab !== 'quelle'}
          >
            {/* Source paths and run protocol need MANAGER (canEditSource); Umfang is for all. */}
            {details ? (
              <LibrarySourceSection
                libraryId={libraryId}
                library={details}
                canEditSource={canEdit}
                erasing={erasing}
                runs={runs}
                running={running}
                unlistedScopeKeys={run.unlistedScopeKeys}
                statusUnknown={isRunning && run.statusUnknown}
                onFullSync={fullSync}
                onIndex={
                  connectorSourceType && mayManageDocuments
                    ? () => void triggerIndexing(libraryId, connectorSourceType)
                    : undefined
                }
                indexHint={connectorConfiguration?.runsHint ?? undefined}
              />
            ) : storeError ? (
              <Typography sx={{ color: 'text.secondary' }}>
                Die Quelle lässt sich anzeigen, sobald die Bibliothek vollständig geladen ist.
              </Typography>
            ) : (
              <LoadingState shape="lines" count={4} />
            )}
          </Box>
        )}

        {showMetadataTab && (
          <Box
            role="tabpanel"
            id="library-tabpanel-metadaten"
            aria-labelledby="library-tab-metadaten"
            hidden={activeTab !== 'metadaten'}
          >
            <LibraryMetadataTab
              libraryId={libraryId}
              mayChange={mayChange}
              canEdit={canEdit}
              active={activeTab === 'metadaten'}
              onFieldsChanged={() => setFieldsVersion((version) => version + 1)}
            />
          </Box>
        )}

        <Box
          role="tabpanel"
          id="library-tabpanel-freigaben"
          aria-labelledby="library-tab-freigaben"
          hidden={activeTab !== 'freigaben'}
        >
          <LibrarySharingTab
            libraryId={libraryId}
            library={library}
            details={details}
            privateLibrary={privateLibrary}
            canEdit={canEdit}
            externalAccessEnabled={externalAccessEnabled}
            onTransferred={() => reloadLibrary()}
            diagnosticsLockSaving={diagnosticsLock.diagnosticsLockSaving}
            diagnosticsLockError={diagnosticsLock.diagnosticsLockError}
            onToggleDiagnosticsLock={() => void diagnosticsLock.toggleDiagnosticsLock()}
            onDismissDiagnosticsLockError={diagnosticsLock.dismissDiagnosticsLockError}
          />
        </Box>

        <Box
          role="tabpanel"
          id="library-tabpanel-zuordnungen"
          aria-labelledby="library-tab-zuordnungen"
          hidden={activeTab !== 'zuordnungen'}
        >
          {activeTab === 'zuordnungen' && (
            <AssetSpacesSection
              assetType="KNOWLEDGE_LIBRARY"
              assetId={libraryId}
              name={library.name}
              canManage={mayChange}
              mayUseInSpace={mayUseInSpace}
              reachFrozen={Boolean(details?.succession ?? library.succession)}
              refreshToken={associationsVersion}
              onChanged={associationsChanged}
            />
          )}
        </Box>
      </Box>
    </Box>
  )
}
