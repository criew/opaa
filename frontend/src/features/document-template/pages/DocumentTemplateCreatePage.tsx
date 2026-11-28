import { useState } from 'react'
import { useNavigate } from 'react-router'
import WizardLayout from '@/shared/ui/wizard/WizardLayout'
import WizardReview from '@/shared/ui/wizard/WizardReview'
import { useFieldError } from '@/shared/ui/wizard/useFieldError'
import { useWizardSteps } from '@/shared/ui/wizard/useWizardSteps'
import { STEP_MASTER_DATA, STEP_REVIEW } from '@/shared/ui/wizard/wizardSteps'
import {
  AssetNameFields,
  AssetSharingStep,
  applyPendingGrantsAfterCreation,
  responsibleRequest,
  masterDataReview,
  sharingReview,
  useAssetSharing,
} from '@/features/asset'
import { confirmAction } from '@/shared/stores/confirmStore'
import { notify } from '@/shared/stores/notificationStore'
import { useMyCapabilities } from '@/shared/session/useMyCapabilities'
import { capabilityMissingMessage } from '@/shared/utils/labels'
import { CATALOG_ROUTE, documentTemplateRoute } from '@/shared/routes'
import { apiFieldErrors } from '@/shared/api/apiErrorDetails'
import { createDocumentTemplate } from '../api/documentTemplateApi'
import TemplateFilePicker from '../components/TemplateFilePicker'
import { errorMessage } from '@/shared/utils/errorMessage'

const STEPS = [STEP_MASTER_DATA, 'Freigaben', STEP_REVIEW] as const
const STEP_SHARING = 1

/**
 * The creation wizard of a document template: Stammdaten with name, description and the Word
 * file, Freigaben (owner and rights), Prüfen - the steps of the other asset wizards. The file is
 * checked only on creation; a rejection names what is wrong with it.
 */
export default function DocumentTemplateCreatePage() {
  const navigate = useNavigate()
  const { isMissing } = useMyCapabilities()

  const wizard = useWizardSteps(STEPS.length)
  const { activeStep } = wizard
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [name, setName] = useState('')
  const nameCheck = useFieldError('Name fehlt')
  const [description, setDescription] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const fileCheck = useFieldError<HTMLButtonElement>('Word-Datei fehlt')
  const sharing = useAssetSharing()
  const { pendingGrants, responsibleDraft } = sharing

  const missingCapability = isMissing('CREATE_TEMPLATE')
    ? capabilityMissingMessage('CREATE_TEMPLATE')
    : null
  const isDirty =
    name.trim() !== '' || description.trim() !== '' || file !== null || pendingGrants.length > 0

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
    navigate(CATALOG_ROUTE)
  }

  const handleNext = () => {
    if (activeStep === 0) {
      // Both fields report at once; the focus goes to the first one missing.
      const fileThere = fileCheck.check(file !== null)
      const nameThere = nameCheck.check(name.trim() !== '')
      if (!nameThere || !fileThere) return
    }
    if (activeStep === STEP_SHARING && !sharing.check(true)) return
    wizard.next()
  }

  const changeAt = (step: number) => {
    setError(null)
    wizard.changeAt(step)
  }

  const handleCreate = async () => {
    if (!file || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const created = await createDocumentTemplate({
        file,
        name: name.trim(),
        description: description.trim() || null,
        ownerType: sharing.ownerType,
        ownerId: sharing.ownerId,
        responsible: responsibleRequest(responsibleDraft),
      })
      await applyPendingGrantsAfterCreation('DOCUMENT_TEMPLATE', created.id, pendingGrants)
      notify(`„${name.trim()}“ wurde angelegt.`, 'success')
      navigate(documentTemplateRoute(created.id))
    } catch (err) {
      // A refused unit takes the server's word to its step and field; anything else stays here.
      const refusedUnit = apiFieldErrors(err).find((field) => field.field === 'responsible')
      if (refusedUnit) {
        wizard.setActiveStep(STEP_SHARING)
        wizard.returnToReviewNext()
        sharing.responsibleCheck.fail(refusedUnit.message)
      } else {
        setError(errorMessage(err, 'Die Vorlage konnte nicht angelegt werden'))
      }
      setSubmitting(false)
    }
  }

  return (
    <WizardLayout
      object="Neue Vorlage"
      steps={STEPS}
      activeStep={activeStep}
      failed={nameCheck.error !== null || fileCheck.error !== null || sharing.failed}
      createBlockedBy={missingCapability}
      error={error}
      footerNote={activeStep === STEP_SHARING ? sharing.pendingNote : null}
      footerSeparated={!wizard.isReview}
      submitting={submitting}
      createAnnouncement="Vorlage wird angelegt"
      onCancel={() => void handleCancel()}
      onBack={wizard.back}
      onNext={handleNext}
      onCreate={() => void handleCreate()}
    >
      {activeStep === 0 && (
        <>
          <AssetNameFields
            idPrefix="document-template-create"
            name={name}
            onNameChange={(next) => {
              nameCheck.clear()
              setName(next)
            }}
            nameError={nameCheck.error}
            nameInputRef={nameCheck.ref}
            description={description}
            onDescriptionChange={setDescription}
            namePlaceholder="z. B. Vermerk Referat 50"
          />
          <TemplateFilePicker
            file={file}
            onFileChange={(next) => {
              fileCheck.clear()
              setFile(next)
            }}
            error={fileCheck.error}
            buttonRef={fileCheck.ref}
          />
        </>
      )}
      {activeStep === STEP_SHARING && (
        <AssetSharingStep
          idPrefix="document-template-create"
          assetType="DOCUMENT_TEMPLATE"
          sharing={sharing}
          withResponsible
          intro="Eine Gruppe als Eigentümerin übersteht jeden Personalwechsel — für Vorlagen, die ein Referat gemeinsam pflegt, ist sie die haltbarere Wahl."
        />
      )}
      {wizard.isReview && (
        <WizardReview
          entries={[
            ...masterDataReview({ name, description, onChangeMasterData: () => changeAt(0) }),
            { label: 'Word-Datei', value: file?.name ?? '', onChange: () => changeAt(0) },
            ...sharingReview({
              ownerType: sharing.ownerType,
              selectedGroup: sharing.selectedGroup,
              pendingGrants,
              onChangeSharing: () => changeAt(STEP_SHARING),
            }),
            {
              label: 'Verantwortliche Stelle',
              value: responsibleDraft.text.trim(),
              onChange: () => changeAt(STEP_SHARING),
            },
          ]}
        />
      )}
    </WizardLayout>
  )
}
