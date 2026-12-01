import { useEffect, useRef, useState } from 'react'
import Alert from '@mui/material/Alert'
import { useLocation, useNavigate } from 'react-router'
import WizardLayout from '@/shared/ui/wizard/WizardLayout'
import { useFieldError } from '@/shared/ui/wizard/useFieldError'
import { notify } from '@/shared/stores/notificationStore'
import { CATALOG_ROUTE, type NewPrivateLibraryState } from '@/shared/routes'
import { sourceRegistration } from '../components/sources/registry'
import type { SourceFormContext } from '../components/sourceCore/types'
import type { SourceSetupHandle } from '../components/setup/SourceSetupRows'
import type { SetupRowId } from '../components/sourceCore/setupTypes'
import LibraryReviewStep from '../components/LibraryReviewStep'
import { libraryReviewEntries } from '../components/libraryReviewEntries'
import { privateConnection, profileOfChoice } from '../components/connectionChoice'
import { PRIVATE_LIBRARY_NOTE } from '../components/privateLibrary'
import { rememberConsentIntent, draftValues, type WizardDraft } from '../components/sourceConsent'
import { forgetConsentIntent } from '@/features/connection'
import { startAccountAuthorization, startSourceAuthorization } from '@/features/connection'
import { leaveFor } from '@/shared/api/leaveApp'
import { apiErrorCode } from '@/shared/api/apiErrorDetails'
import {
  sourceConnectionOf,
  switchConnection,
  withConnection,
  withoutFixed,
} from '../components/sourceCore/sourceConnection'
import {
  scheduleValuesFrom,
  validateScheduleValues,
  type ConfluenceFullSyncRhythm,
  type LibraryScheduleValues,
} from '../utils/librarySchedule'
import { confirmAction } from '@/shared/stores/confirmStore'
import { useLibraryStore } from '../stores/libraryStore'
import { useIndexingStore } from '../stores/indexingStore'
import { useMyCapabilities } from '@/shared/session/useMyCapabilities'
import { useAssetSharing } from '@/features/asset'
import { applyPendingGrantsAfterCreation } from '@/features/asset'
import { capabilityMissingMessage } from '@/shared/utils/labels'
import type {
  Capability,
  ConnectedAccount,
  SourceTypeKey,
  PendingSourceConnection,
} from '@/shared/api/types'
import {
  ACCOUNT_REQUIRED,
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
  sourceValuesDirty,
  stepsFor,
} from '../components/libraryCreateWizard'
import { useSourceTypeChoice } from '../components/useSourceTypeChoice'
import CreateSourceSetupStep from '../components/CreateSourceSetupStep'
import CreateMasterDataStep from '../components/CreateMasterDataStep'
import CreateSharingStep from '../components/CreateSharingStep'
import { libraryCreateRequest } from '../components/libraryCreateRequest'
import CreateSourceTypeStep from '../components/CreateSourceTypeStep'
import { useCreateConnectionChoice } from '../components/useCreateConnectionChoice'
import { errorMessage } from '@/shared/utils/errorMessage'

/**
 * The creation wizard for knowledge libraries. Each step uses the forms of the matching detail
 * tab: source forms, connection test, schedule and release blocks are shared components.
 */
export default function LibraryCreatePage() {
  const navigate = useNavigate()
  const location = useLocation()
  const createNewLibrary = useLibraryStore((s) => s.createNewLibrary)
  const triggerIndexing = useIndexingStore((s) => s.triggerIndexing)

  // A consent for the source leaves for the provider; the wizard comes back on „Quelle einrichten“.
  const [restored] = useState(restoredDraft)
  const draft = restored?.draft
  // From „Verbundene Konten“: a private library on the account just connected, from Stammdaten on.
  const [privateStart] = useState(() =>
    restored
      ? null
      : ((location.state as Partial<NewPrivateLibraryState> | null)?.privateAccount ?? null),
  )
  const [activeStep, setActiveStep] = useState(restored ? SOURCE_SETUP_INDEX : privateStart ? 1 : 0)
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
  const sharing = useAssetSharing({
    ownerType: draft?.ownerType,
    selectedGroup: draft?.selectedGroup,
    pendingGrants: draft?.pendingGrants,
  })
  const { ownerType, selectedGroup, groupCheck, pendingGrants } = sharing

  const [chosenType, setSourceType] = useState<SourceTypeKey>(
    draft?.sourceType ?? (privateStart?.sourceType as SourceTypeKey | undefined) ?? 'UPLOAD',
  )
  // The entered values of every source form by type key, kept across tile changes.
  const [sourceValues, setSourceValues] = useState<Record<SourceTypeKey, unknown>>(() =>
    restoredSourceValues(restored),
  )
  // The chosen profile (or OWN_ADDRESS) by type key; what stands in effect derives from it.
  const [chosenConnections, setChosenConnections] = useState<Record<SourceTypeKey, string>>(
    () =>
      draft?.chosenConnections ??
      (privateStart
        ? { [privateStart.sourceType]: privateConnection(privateStart.profileId) }
        : {}),
  )
  // Default nightly, so the simple case needs no input.
  const [schedule, setSchedule] = useState<LibraryScheduleValues>(
    () => draft?.schedule ?? { ...scheduleValuesFrom(null), frequency: 'DAILY', time: '02:00' },
  )
  // The first run starts right after creation unless switched off.
  const [startFirstRun, setStartFirstRun] = useState(draft?.startFirstRun ?? true)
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
  const [authorizingAccount, setAuthorizingAccount] = useState(false)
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

  const {
    descriptor,
    profileOptions,
    selectable,
    connectionChoice,
    privateLibrary,
    chosenProfile,
    connection,
    consentProfile,
    pendingConnection,
    awaitsConsent,
    unconnected,
    accountProfile,
    awaitsAccount,
    showConnectionSelect,
  } = useCreateConnectionChoice({
    sourceType,
    configuration,
    sourceTypes,
    chosen: chosenConnections[sourceType] ?? null,
    pending,
  })
  const groupResponsible =
    consentProfile !== undefined && ownerType === 'GROUP' && selectedGroup !== null
  const steps = stepsFor(uploadLibrary, privateLibrary)
  const reviewKey = `${sourceType}|${steps.join('|')}`
  const returnToReview = reviewSteps === reviewKey
  const currentStep = steps[Math.min(activeStep, steps.length - 1)]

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

  const isDirty =
    name.trim() !== '' ||
    description.trim() !== '' ||
    sourceValuesDirty(sourceValues) ||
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

  /** The entries that survive the trip to the provider; never a secret. */
  function currentDraft(): WizardDraft {
    return {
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
    }
  }

  /** The own account is connected in place: the private way on it is usable from now on. */
  function handleAccountConnected(account: ConnectedAccount) {
    setError(null)
    setStepFailed(false)
    notify(`Ihr Konto ist mit „${account.profileName}“ verbunden.`, 'success')
    profileOptions.retry?.()
  }

  /** Keeps the draft and leaves for the provider's consent to the own account; it returns here. */
  async function handleAuthorizeAccount() {
    if (!accountProfile || authorizingAccount) return
    setAuthorizingAccount(true)
    setError(null)
    rememberConsentIntent({
      purpose: 'ACCOUNT_LIBRARY_NEW',
      profileId: accountProfile.profileId,
      draft: currentDraft(),
    })
    try {
      const started = await startAccountAuthorization(accountProfile.profileId)
      leaveFor(started.authorizationUrl)
    } catch (err) {
      forgetConsentIntent()
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Die Anmeldung beim Anbieter ließ sich nicht starten.',
      )
      setAuthorizingAccount(false)
    }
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
      draft: currentDraft(),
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
      if (awaitsAccount) {
        setError(ACCOUNT_REQUIRED)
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
    if (currentStep === STEP_SHARING && !sharing.check(false)) return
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
      const libraryId = await createNewLibrary(
        libraryCreateRequest({
          name,
          description,
          sourceType,
          configuration,
          values,
          formContext,
          uploadLibrary,
          schedule,
          confluenceRhythm,
          privateLibrary,
          ownerType,
          selectedGroup,
          connection,
          pendingConnection,
          groupResponsible,
          responsibleIsGroup,
        }),
      )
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
  const reviewEntries = libraryReviewEntries({
    sourceTypeName: displayNameOf(sourceType),
    name,
    description,
    configuration,
    values,
    formContext,
    connectionLead,
    schedule,
    confluenceRhythm,
    startFirstRun,
    steps,
    ownerType,
    selectedGroup,
    pendingGrantCount: pendingGrants.length,
    changeAt,
  })
  return (
    <WizardLayout
      object="Neue Wissensbibliothek"
      steps={steps}
      activeStep={activeStep}
      failed={stepFailed || nameCheck.error !== null || sharing.failed}
      createBlockedBy={missingCapability}
      error={error}
      footerNote={currentStep === STEP_SHARING ? sharing.pendingNote : null}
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
      {currentStep === STEP_SOURCE_TYPE && (
        <CreateSourceTypeStep
          loaded={sourceTypesLoaded}
          failed={Boolean(sourceTypesError)}
          onRetry={reloadSourceTypes}
          shownTypes={shownTypes}
          value={sourceType}
          onChange={(next) => {
            setSourceType(next)
            setError(null)
          }}
          displayNameOf={displayNameOf}
          missingFor={missingFor}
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
          unconnected={unconnected}
          accountProfile={accountProfile}
          onAccountConnected={handleAccountConnected}
          onAuthorizeAccount={() => void handleAuthorizeAccount()}
          authorizingAccount={authorizingAccount}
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
        <CreateMasterDataStep
          uploadLibrary={uploadLibrary}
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
        />
      )}

      {currentStep === STEP_SHARING && (
        <CreateSharingStep
          ownerType={ownerType}
          onOwnerTypeChange={(next) => {
            groupCheck.clear()
            sharing.setOwnerType(next)
            setError(null)
          }}
          myGroups={sharing.myGroups}
          selectedGroup={selectedGroup}
          onSelectedGroupChange={(group) => {
            groupCheck.clear()
            sharing.setSelectedGroup(group)
          }}
          groupError={groupCheck.error}
          groupInputRef={groupCheck.ref}
          connectsSource={consentProfile !== undefined}
          groupResponsible={groupResponsible}
          responsibleIsGroup={responsibleIsGroup}
          onResponsibleIsGroupChange={setResponsibleIsGroup}
          pendingGrants={pendingGrants}
          onPendingGrantsChange={sharing.setPendingGrants}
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
