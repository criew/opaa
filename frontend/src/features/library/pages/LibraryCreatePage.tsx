import { useEffect, useRef, useState } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useNavigate } from 'react-router'
import WizardLayout from '@/shared/ui/wizard/WizardLayout'
import { useFieldError } from '@/shared/ui/wizard/useFieldError'
import { notify } from '@/shared/stores/notificationStore'
import ChoiceTileGroup from '@/shared/ui/choice/ChoiceTileGroup'
import { CATALOG_ROUTE } from '@/shared/routes'
import { sourceTypeIcon as SourceTypeIcon } from '@/features/connection'
import { registeredSourceTypes, sourceRegistration } from '../components/sources/registry'
import type { SourceFormContext } from '../components/sourceCore/types'
import type { SourceSetupHandle } from '../components/setup/SourceSetupRows'
import type { SetupRowId } from '../components/sourceCore/setupTypes'
import { scheduleSummary } from '../components/setup/scheduleSummary'
import LibraryReviewStep, { type ReviewEntry } from '../components/LibraryReviewStep'
import {
  OWN_ADDRESS,
  effectiveConnection,
  onlyPersons,
  privateProfileOf,
  profileOfChoice,
  selectableConnections,
} from '../components/connectionChoice'
import { PRIVATE_LIBRARY_NOTE } from '../components/privateLibrary'
import { connectsSource, rememberConsentIntent, draftValues } from '../components/sourceConsent'
import { forgetConsentIntent } from '@/features/connection'
import { startSourceAuthorization } from '@/features/connection'
import { leaveFor } from '@/shared/api/leaveApp'
import { apiErrorCode } from '@/shared/api/apiErrorDetails'
import {
  connectionFields,
  ownAddressAllowed,
  payloadUnder,
  sourceConnectionOf,
  switchConnection,
  withConnection,
  withoutFixed,
} from '../components/sourceCore/sourceConnection'
import { useConnectionProfileOptions } from '@/features/connection'
import {
  scheduleUpdateFrom,
  scheduleValuesFrom,
  validateScheduleValues,
  type ConfluenceFullSyncRhythm,
  type LibraryScheduleValues,
} from '../utils/librarySchedule'
import { confirmAction } from '@/shared/stores/confirmStore'
import { useLibraryStore } from '../stores/libraryStore'
import { useIndexingStore } from '../stores/indexingStore'
import { useMyCapabilities } from '@/shared/session/useMyCapabilities'
import { useMyGroups } from '@/features/principal'
import { AssetNameFields } from '@/features/asset'
import { applyPendingGrantsAfterCreation, type PendingGrant } from '@/features/asset'
import { capabilityMissingMessage } from '@/shared/utils/labels'
import { documentSourceTypeDescription } from '../components/sources/sourceLabels'
import type {
  Capability,
  SourceTypeKey,
  GroupListResponse,
  AssetOwnerType,
  PendingSourceConnection,
} from '@/shared/api/types'
import {
  CONSENT_REQUIRED,
  NOTHING_CREATABLE,
  PENDING_CONNECTION_UNUSABLE,
  SOURCE_SETUP_INDEX,
  STEP_MASTER_DATA,
  STEP_REVIEW,
  STEP_SHARING,
  STEP_SOURCE_SETUP,
  STEP_SOURCE_TYPE,
  restoredDraft,
  restoredSourceValues,
  stepsFor,
} from '../components/libraryCreateWizard'
import { useSourceTypeChoice } from '../components/useSourceTypeChoice'
import CreateSourceSetupStep from '../components/CreateSourceSetupStep'
import CreateSharingStep from '../components/CreateSharingStep'
import LoadError from '@/shared/ui/states/LoadError'
import LoadingState from '@/shared/ui/states/LoadingState'
import { iconSize } from '@/shared/theme/tokens'
import { errorMessage } from '@/shared/utils/errorMessage'

/**
 * The creation wizard for knowledge libraries. Each step uses the forms of the matching detail
 * tab: source forms, connection test, schedule and release blocks are shared components.
 */
export default function LibraryCreatePage() {
  const navigate = useNavigate()
  const createNewLibrary = useLibraryStore((s) => s.createNewLibrary)
  const triggerIndexing = useIndexingStore((s) => s.triggerIndexing)

  // A consent for the source leaves for the provider; the wizard comes back on „Quelle einrichten“.
  const [restored] = useState(restoredDraft)
  const draft = restored?.draft
  const [activeStep, setActiveStep] = useState(restored ? SOURCE_SETUP_INDEX : 0)
  const [error, setError] = useState<string | null>(null)
  const setupRef = useRef<SourceSetupHandle>(null)
  // The open row of „Quelle“: the first, or the one „Ändern“ asked for.
  const [initialRow, setInitialRow] = useState<SetupRowId | null>('connection')
  // Source type and step list „Ändern“ left from: while both hold, „Weiter“ returns to „Prüfen“;
  // another source type walks its steps.
  const [reviewSteps, setReviewSteps] = useState<string | null>(null)
  const [stepFailed, setStepFailed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  // ADR-0036, Entscheidung 5: uploads and connectors are separate Anlegerechte; a missing right is
  // explained, not hidden.
  const { isMissing } = useMyCapabilities()

  const [name, setName] = useState(draft?.name ?? '')
  const nameCheck = useFieldError('Name fehlt')
  const [description, setDescription] = useState(draft?.description ?? '')
  const [ownerType, setOwnerType] = useState<AssetOwnerType>(draft?.ownerType ?? 'USER')
  const [selectedGroup, setSelectedGroup] = useState<GroupListResponse | null>(
    draft?.selectedGroup ?? null,
  )
  const myGroups = useMyGroups()
  const groupCheck = useFieldError('Gruppe fehlt')

  const [chosenType, setSourceType] = useState<SourceTypeKey>(draft?.sourceType ?? 'UPLOAD')
  // The entered values of every source form by type key, kept across tile changes.
  const [sourceValues, setSourceValues] = useState<Record<SourceTypeKey, unknown>>(() =>
    restoredSourceValues(restored),
  )
  // The chosen profile (or OWN_ADDRESS) by type key; what stands in effect derives from it.
  const [chosenConnections, setChosenConnections] = useState<Record<SourceTypeKey, string>>(
    draft?.chosenConnections ?? {},
  )
  // Default nightly, so the simple case needs no input.
  const [schedule, setSchedule] = useState<LibraryScheduleValues>(
    () => draft?.schedule ?? { ...scheduleValuesFrom(null), frequency: 'DAILY', time: '02:00' },
  )
  // The first run starts right after creation unless switched off.
  const [startFirstRun, setStartFirstRun] = useState(draft?.startFirstRun ?? true)
  const [pendingGrants, setPendingGrants] = useState<PendingGrant[]>(draft?.pendingGrants ?? [])
  // The consent given at the provider, by the profile it was given on; it waits for the creation.
  const [pending, setPending] = useState<{
    profileId: string
    connection: PendingSourceConnection
  } | null>(() =>
    restored?.pending ? { profileId: restored.profileId, connection: restored.pending } : null,
  )
  const [serviceAccountConfirmed, setServiceAccountConfirmed] = useState(false)
  const [confirmationMissing, setConfirmationMissing] = useState(false)
  const [connectingSource, setConnectingSource] = useState(false)
  const [responsibleIsGroup, setResponsibleIsGroup] = useState(draft?.responsibleIsGroup ?? false)

  const {
    sourceTypes,
    sourceTypesError,
    sourceTypesLoaded,
    reloadSourceTypes,
    displayNameOf,
    acceptsUploads,
    capabilityFor,
    missingFor,
    releaseMissingFor,
    shownTypes,
    nothingUsable,
    sourceType,
  } = useSourceTypeChoice(chosenType, isMissing)

  const uploadLibrary = acceptsUploads(sourceType)
  const configuration = uploadLibrary
    ? null
    : (sourceRegistration(sourceType)?.configuration ?? null)
  const valuesKey = configuration?.valuesKey ?? sourceType

  // The profile is chosen by the wizard above the form and hands it address, auth type and defaults.
  const descriptor = sourceTypes.find((d) => d.type === sourceType)
  const admitsProfiles =
    configuration !== null && descriptor !== undefined && descriptor.profileSupport !== 'FORBIDDEN'
  const profileOptions = useConnectionProfileOptions(admitsProfiles ? sourceType : null)
  // The private way exists only on a profile with an own connected account (ownAccount).
  const selectable =
    admitsProfiles && descriptor
      ? selectableConnections(descriptor, profileOptions.options, true)
      : []
  const connectionChoice =
    admitsProfiles && descriptor
      ? effectiveConnection(
          chosenConnections[sourceType] ?? null,
          selectable,
          onlyPersons(descriptor),
        )
      : OWN_ADDRESS
  const privateLibrary = privateProfileOf(connectionChoice) !== null
  const chosenProfile = profileOptions.options.find(
    (option) => option.id === profileOfChoice(connectionChoice),
  )
  const connection = chosenProfile ? sourceConnectionOf(chosenProfile) : undefined
  const consentProfile = connectsSource(chosenProfile, privateLibrary) ? chosenProfile : undefined
  const pendingConnection =
    consentProfile && pending?.profileId === consentProfile.id ? pending.connection : null
  const awaitsConsent = consentProfile !== undefined && pendingConnection === null
  const groupResponsible =
    consentProfile !== undefined && ownerType === 'GROUP' && selectedGroup !== null
  const steps = stepsFor(uploadLibrary, privateLibrary)
  const reviewKey = `${sourceType}|${steps.join('|')}`
  const returnToReview = reviewSteps === reviewKey
  const currentStep = steps[Math.min(activeStep, steps.length - 1)]
  const showConnectionSelect =
    admitsProfiles &&
    descriptor !== undefined &&
    !(
      profileOptions.loaded &&
      profileOptions.error === null &&
      profileOptions.options.length === 0 &&
      ownAddressAllowed(descriptor)
    )

  // Types sharing a valuesKey may differ in fields: the empty values fill what is missing.
  const enteredValues = (entered: unknown): unknown =>
    configuration
      ? { ...(configuration.empty as object), ...(entered as object | undefined) }
      : entered
  const values: unknown = withConnection(enteredValues(sourceValues[valuesKey]), connection)
  const formContext: SourceFormContext = {
    mode: 'create',
    sourceType,
    idPrefix: 'library-create',
    credentialsStored: false,
    connection,
    privateLibrary,
    pendingConnectionId: pendingConnection?.id,
  }

  /** A new choice of way; address and fixed fields of the previous one do not carry over. */
  function chooseConnection(next: string) {
    if (next === connectionChoice) return
    setChosenConnections((prev) => ({ ...prev, [sourceType]: next }))
    const nextOption = profileOptions.options.find((option) => option.id === profileOfChoice(next))
    // Private and shared on the same profile share its address and fixed fields.
    if (configuration && profileOfChoice(next) !== profileOfChoice(connectionChoice)) {
      setSourceValues((prev) => ({
        ...prev,
        [valuesKey]: switchConnection(
          values,
          configuration.empty,
          connection,
          nextOption ? sourceConnectionOf(nextOption) : null,
          configuration.addressDerived,
        ),
      }))
    }
    setError(null)
  }
  // A new library has no own rhythm; empty means the instance's.
  const confluenceRhythm: ConfluenceFullSyncRhythm | undefined = configuration?.fullSyncRhythm
    ? { intervalDays: null, defaultDays: descriptor?.fullSyncIntervalDefaultDays ?? null }
    : undefined
  // Without the list of source types nothing may be chosen, not even a default upload library.
  const typesUnavailable = !sourceTypesLoaded || sourceTypesError != null

  const requiredCapability: Capability = capabilityFor(sourceType)
  const missingCapability = nothingUsable
    ? NOTHING_CREATABLE
    : isMissing(requiredCapability)
      ? capabilityMissingMessage(requiredCapability)
      : releaseMissingFor(sourceType)

  // Back from the provider: the draft is consumed; the layout puts the focus on the step's title.
  useEffect(() => {
    if (restored) forgetConsentIntent()
  }, [restored])

  /** The configuration whose form keeps its values under `key`. */
  const configurationForValues = (key: string) =>
    registeredSourceTypes
      .map((type) => ({ type, registered: sourceRegistration(type)?.configuration }))
      .find(({ type, registered }) => registered && (registered.valuesKey ?? type) === key)
      ?.registered

  const isDirty =
    name.trim() !== '' ||
    description.trim() !== '' ||
    Object.entries(sourceValues).some(([key, entered]) =>
      Boolean(configurationForValues(key)?.isDirty(entered)),
    ) ||
    (!privateLibrary && pendingGrants.length > 0) ||
    pending !== null

  const handleCancel = async () => {
    if (isDirty) {
      const confirmed = await confirmAction({
        question: 'Eingaben verwerfen?',
        consequence: 'Der Assistent schließt, ohne etwas anzulegen; Ihre Eingaben gehen verloren.',
        confirmLabel: 'Verwerfen',
        tone: 'caution',
      })
      if (!confirmed) return
    }
    forgetConsentIntent()
    navigate(CATALOG_ROUTE)
  }

  /** Keeps the draft for the return and leaves for the provider's consent in this tab. */
  async function handleConnectSource() {
    if (!consentProfile || connectingSource) return
    if (!serviceAccountConfirmed) {
      setConfirmationMissing(true)
      return
    }
    setConnectingSource(true)
    setError(null)
    rememberConsentIntent({
      purpose: 'LIBRARY_NEW',
      profileId: consentProfile.id,
      draft: {
        sourceType,
        chosenConnections,
        sourceValues: draftValues(sourceValues[valuesKey], configuration?.draftFields ?? []),
        schedule,
        startFirstRun,
        name,
        description,
        ownerType,
        selectedGroup,
        pendingGrants,
        responsibleIsGroup,
      },
    })
    try {
      const started = await startSourceAuthorization({
        profileId: consentProfile.id,
        purpose: 'LIBRARY_NEW',
        serviceAccountConfirmed: true,
      })
      leaveFor(started.authorizationUrl)
    } catch (err) {
      forgetConsentIntent()
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Die Anmeldung beim Anbieter ließ sich nicht starten.',
      )
      setConnectingSource(false)
    }
  }

  const handleNext = async () => {
    if (currentStep === STEP_SOURCE_TYPE && typesUnavailable) {
      setError(
        sourceTypesError
          ? 'Die Quellarten konnten nicht geladen werden.'
          : 'Die Quellarten werden noch geladen',
      )
      return
    }
    // The hint above the step bar already says why nothing can be created.
    if (currentStep === STEP_SOURCE_TYPE && nothingUsable) return
    if (currentStep === STEP_SOURCE_SETUP && configuration) {
      if (connectionChoice === null) {
        setError(
          !profileOptions.loaded
            ? 'Die Zugänge werden noch geladen'
            : selectable.length > 0
              ? 'Bitte wählen Sie einen Zugang.'
              : 'Für diese Quellart steht Ihnen kein Zugang zur Verfügung.',
        )
        setStepFailed(true)
        return
      }
      if (awaitsConsent) {
        setError(CONSENT_REQUIRED)
        setStepFailed(true)
        return
      }
      // Every row at once, then the connection test unless it already passed.
      if (!(await setupRef.current?.submit())) {
        setStepFailed(true)
        return
      }
    }
    if (currentStep === STEP_MASTER_DATA && !nameCheck.check(name.trim() !== '')) return
    if (
      currentStep === STEP_SHARING &&
      !groupCheck.check(ownerType !== 'GROUP' || selectedGroup !== null)
    ) {
      return
    }
    setError(null)
    setStepFailed(false)
    if (currentStep === STEP_SOURCE_TYPE && !returnToReview) setInitialRow('connection')
    setActiveStep((s) => (returnToReview ? steps.indexOf(STEP_REVIEW) : s + 1))
    setReviewSteps(null)
  }

  /** „Ändern“ on the review step: to the step (and row) of the answer, and back after „Weiter“. */
  const changeAt = (step: string, row: SetupRowId | null = null) => {
    setInitialRow(row)
    setReviewSteps(reviewKey)
    setError(null)
    setActiveStep(steps.indexOf(step))
  }

  const handleCreate = async () => {
    if (submitting) return
    // „Prüfen“ follows both checks; a gap leads back to the step that asks for it.
    if (name.trim() === '') {
      setActiveStep(steps.indexOf(STEP_MASTER_DATA))
      return
    }
    if (!privateLibrary && ownerType === 'GROUP' && !selectedGroup) {
      setActiveStep(steps.indexOf(STEP_SHARING))
      return
    }
    const scheduleError = validateScheduleValues(schedule, confluenceRhythm)
    if (scheduleError) {
      setError(scheduleError)
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const source = configuration
        ? payloadUnder(configuration.toPayload(values), connectionFields(formContext))
        : {}
      // Creation and schedule are set atomically; an upload library gets none (only DISABLED).
      const scheduled = !uploadLibrary
        ? scheduleUpdateFrom(schedule, confluenceRhythm, 'create')
        : undefined
      const sourceSettings =
        source.sourceSettings || scheduled?.sourceSettings
          ? { ...source.sourceSettings, ...scheduled?.sourceSettings }
          : undefined
      // A private library belongs to the caller alone and carries no grant but hers.
      const owner = privateLibrary ? 'USER' : ownerType
      const libraryId = await createNewLibrary({
        name: name.trim(),
        description: description.trim() || undefined,
        ownerType: owner,
        ownerId: owner === 'GROUP' ? (selectedGroup?.id ?? undefined) : undefined,
        sourceType,
        ...(connection ? { connectionProfileId: connection.profileId } : {}),
        ...(privateLibrary ? { privateLibrary: true } : {}),
        ...(pendingConnection ? { pendingConnectionId: pendingConnection.id } : {}),
        ...(pendingConnection && groupResponsible && responsibleIsGroup && selectedGroup
          ? { sourceConnectionResponsible: { type: 'GROUP' as const, id: selectedGroup.id } }
          : {}),
        ...source,
        sourceSettings,
        ...(scheduled ? { schedule: scheduled.schedule } : {}),
      })
      if (!privateLibrary) {
        await applyPendingGrantsAfterCreation('KNOWLEDGE_LIBRARY', libraryId, pendingGrants)
      }
      if (!uploadLibrary && startFirstRun) {
        // Awaited so the detail page finds the run in the store; triggerIndexing never throws.
        await triggerIndexing(libraryId, sourceType)
      }
      forgetConsentIntent()
      notify(`„${name.trim()}“ wurde angelegt.`, 'success')
      // The detail page shows its next steps after this handover.
      navigate(`/libraries/${libraryId}?justCreated=1`)
    } catch (err) {
      if (apiErrorCode(err) === 'PENDING_CONNECTION_UNUSABLE') {
        // Expired or used up: back to „Quelle einrichten“ to connect again.
        setPending(null)
        setServiceAccountConfirmed(false)
        setActiveStep(steps.indexOf(STEP_SOURCE_SETUP))
        setError(PENDING_CONNECTION_UNUSABLE)
      } else {
        setError(errorMessage(err, 'Bibliothek konnte nicht erstellt werden'))
      }
      setSubmitting(false)
    }
  }

  const firstRunHint =
    configuration?.firstRunHint ??
    'Der erste Lauf liest die Quelle vollständig ein; sein Stand bleibt auf der Detailseite sichtbar.'
  const setup = configuration?.setup
  const connectionLead = chosenProfile
    ? `Zugang „${chosenProfile.name}“${privateLibrary ? ', eigenes Konto' : ''}`
    : null
  const reviewEntries: ReviewEntry[] = [
    {
      label: 'Quellart',
      value: displayNameOf(sourceType),
      onChange: () => changeAt(STEP_SOURCE_TYPE),
    },
    { label: 'Name', value: name.trim(), onChange: () => changeAt(STEP_MASTER_DATA) },
    {
      label: 'Beschreibung',
      value: description.trim(),
      onChange: () => changeAt(STEP_MASTER_DATA),
    },
    ...(configuration && setup
      ? setup.sections.map((section) => ({
          label: section.id === 'connection' ? 'Verbindung' : 'Umfang',
          value:
            section.id === 'connection'
              ? [connectionLead, section.summary(values, formContext)]
                  .filter((part) => typeof part === 'string' && part !== '')
                  .join(' · ') || null
              : section.summary(values, formContext),
          onChange: () => changeAt(STEP_SOURCE_SETUP, section.id),
        }))
      : []),
    ...(configuration
      ? [
          {
            label: 'Zeitplan',
            value: `${scheduleSummary(schedule, confluenceRhythm)}${startFirstRun ? ' · erste Indizierung sofort' : ''}`,
            onChange: () => changeAt(STEP_SOURCE_SETUP, 'schedule' as const),
          },
        ]
      : []),
    ...(steps.includes(STEP_SHARING)
      ? [
          {
            label: 'Eigentum',
            value: ownerType === 'GROUP' ? `Gruppe ${selectedGroup?.name ?? ''}` : 'Mein Konto',
            onChange: () => changeAt(STEP_SHARING),
          },
          {
            label: 'Freigaben',
            value:
              pendingGrants.length === 0
                ? 'keine'
                : pendingGrants.length === 1
                  ? '1 vorgemerkt'
                  : `${pendingGrants.length} vorgemerkt`,
            onChange: () => changeAt(STEP_SHARING),
          },
        ]
      : []),
  ]
  return (
    <WizardLayout
      object="Neue Wissensbibliothek"
      steps={steps}
      activeStep={activeStep}
      failed={stepFailed || nameCheck.error !== null || groupCheck.error !== null}
      createBlockedBy={missingCapability}
      error={error}
      footerNote={
        currentStep === STEP_SHARING && pendingGrants.length > 0
          ? pendingGrants.length === 1
            ? '1 Freigabe vorgemerkt'
            : `${pendingGrants.length} Freigaben vorgemerkt`
          : null
      }
      // Rows end in their own line; a second above the buttons would double it.
      footerSeparated={currentStep !== STEP_SOURCE_SETUP && currentStep !== STEP_REVIEW}
      // Back from the provider, the focus lands on the step the person left.
      focusTitleOnMount={restored !== null}
      submitting={submitting}
      createAnnouncement="Bibliothek wird angelegt"
      onCancel={() => void handleCancel()}
      onBack={() => {
        setError(null)
        setStepFailed(false)
        setInitialRow(null)
        setReviewSteps(null)
        setActiveStep((s) => s - 1)
      }}
      onNext={() => void handleNext()}
      onCreate={() => void handleCreate()}
    >
      {currentStep === STEP_SOURCE_TYPE && !sourceTypesLoaded && !sourceTypesError && (
        <LoadingState shape="cards" count={4} />
      )}

      {currentStep === STEP_SOURCE_TYPE && sourceTypesError && (
        <Box sx={{ mb: 2 }}>
          <LoadError
            message="Die Quellarten konnten nicht geladen werden."
            onRetry={reloadSourceTypes}
          />
        </Box>
      )}

      {currentStep === STEP_SOURCE_TYPE &&
        sourceTypesLoaded &&
        !sourceTypesError &&
        shownTypes.length > 0 && (
          <ChoiceTileGroup<SourceTypeKey>
            aria-label="Quellart wählen"
            value={sourceType}
            onChange={(next) => {
              setSourceType(next)
              setError(null)
            }}
            tiles={shownTypes.map((type) => ({
              value: type,
              label: displayNameOf(type),
              description: documentSourceTypeDescription(type),
              icon: <SourceTypeIcon sourceType={type} fontSize={iconSize.lg} />,
              disabledReason: missingFor(type),
            }))}
          />
        )}

      {currentStep === STEP_SOURCE_SETUP && setup && (
        <CreateSourceSetupStep
          showConnectionSelect={showConnectionSelect}
          descriptor={descriptor}
          profileOptions={profileOptions}
          connectionChoice={connectionChoice}
          onChooseConnection={chooseConnection}
          connectionLead={connectionLead}
          consentProfile={consentProfile}
          pendingConnection={pendingConnection}
          serviceAccountConfirmed={serviceAccountConfirmed}
          onServiceAccountConfirmedChange={(checked) => {
            setServiceAccountConfirmed(checked)
            if (checked) setConfirmationMissing(false)
          }}
          confirmationMissing={confirmationMissing}
          connectingSource={connectingSource}
          onConnectSource={() => void handleConnectSource()}
          setup={setup}
          awaitsConsent={awaitsConsent}
          setupRef={setupRef}
          initialRow={initialRow}
          values={values}
          formContext={formContext}
          onSourceChange={(patch: object) => {
            // From the latest values: a listing or detection may answer after further typing.
            setSourceValues((prev) => ({
              ...prev,
              [valuesKey]: {
                ...(withConnection(enteredValues(prev[valuesKey]), connection) as object),
                ...withoutFixed(patch, connection),
              },
            }))
            setError(null)
          }}
          schedule={schedule}
          onScheduleChange={(patch) => {
            setSchedule((prev) => ({ ...prev, ...patch }))
            setError(null)
          }}
          confluenceRhythm={confluenceRhythm}
          startFirstRun={startFirstRun}
          onStartFirstRunChange={setStartFirstRun}
          firstRunHint={firstRunHint}
          connectionChoices={selectable.length}
        />
      )}

      {currentStep === STEP_MASTER_DATA && (
        <>
          {uploadLibrary && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              Dokumente laden Sie nach dem Anlegen auf der Detailseite hoch — einzeln oder
              gebündelt.
            </Typography>
          )}
          <AssetNameFields
            idPrefix="library-create"
            name={name}
            onNameChange={(next) => {
              nameCheck.clear()
              setName(next)
              setError(null)
            }}
            nameError={nameCheck.error}
            nameInputRef={nameCheck.ref}
            description={description}
            onDescriptionChange={setDescription}
            namePlaceholder="z. B. Rechtsquellen Soziales"
          />
        </>
      )}

      {currentStep === STEP_SHARING && (
        <CreateSharingStep
          ownerType={ownerType}
          onOwnerTypeChange={(next) => {
            groupCheck.clear()
            setOwnerType(next)
            setError(null)
          }}
          myGroups={myGroups}
          selectedGroup={selectedGroup}
          onSelectedGroupChange={(group) => {
            groupCheck.clear()
            setSelectedGroup(group)
          }}
          groupError={groupCheck.error}
          groupInputRef={groupCheck.ref}
          connectsSource={consentProfile !== undefined}
          groupResponsible={groupResponsible}
          responsibleIsGroup={responsibleIsGroup}
          onResponsibleIsGroupChange={setResponsibleIsGroup}
          pendingGrants={pendingGrants}
          onPendingGrantsChange={setPendingGrants}
        />
      )}

      {currentStep === STEP_REVIEW && (
        <>
          {privateLibrary && (
            <Alert severity="info" data-testid="library-create-private-note">
              {PRIVATE_LIBRARY_NOTE} Sie läuft über Ihr verbundenes Konto auf dem Zugang „
              {connection?.name}“ und lässt sich weder freigeben noch übertragen.
            </Alert>
          )}
          <LibraryReviewStep entries={reviewEntries} />
        </>
      )}
    </WizardLayout>
  )
}
