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
  assetCreationReview,
  useAssetSharing,
} from '@/features/asset'
import { confirmAction } from '@/shared/stores/confirmStore'
import { notify } from '@/shared/stores/notificationStore'
import { usePromptLibraryStore } from '../stores/promptLibraryStore'
import { useMyCapabilities } from '@/shared/session/useMyCapabilities'
import { capabilityMissingMessage } from '@/shared/utils/labels'
import { CATALOG_ROUTE, promptLibraryRoute } from '@/shared/routes'
import { errorMessage } from '@/shared/utils/errorMessage'

const STEPS = [STEP_MASTER_DATA, 'Freigaben', STEP_REVIEW] as const
const STEP_SHARING = 1

/**
 * The creation wizard of a prompt library: Stammdaten, Freigaben (owner and rights), Prüfen. The
 * steps are the knowledge library wizard's own components; only the source steps are left out,
 * since a prompt library has no source.
 */
export default function PromptLibraryCreatePage() {
  const navigate = useNavigate()
  const createLibrary = usePromptLibraryStore((s) => s.createLibrary)
  const { isMissing } = useMyCapabilities()

  const wizard = useWizardSteps(STEPS.length)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [name, setName] = useState('')
  const nameCheck = useFieldError('Name fehlt')
  const [description, setDescription] = useState('')
  const sharing = useAssetSharing()
  const { activeStep } = wizard
  const { pendingGrants } = sharing

  const missingCapability = isMissing('CREATE_PROMPT_LIBRARY')
    ? capabilityMissingMessage('CREATE_PROMPT_LIBRARY')
    : null
  const isDirty = name.trim() !== '' || description.trim() !== '' || pendingGrants.length > 0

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
    if (activeStep === 0 && !nameCheck.check(name.trim() !== '')) return
    if (activeStep === STEP_SHARING && !sharing.check(false)) return
    wizard.next()
  }

  const changeAt = (step: number) => {
    setError(null)
    wizard.changeAt(step)
  }

  const handleCreate = async () => {
    if (submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const id = await createLibrary({
        name: name.trim(),
        description: description.trim() || null,
        ownerType: sharing.ownerType,
        ownerId: sharing.ownerId,
      })
      await applyPendingGrantsAfterCreation('PROMPT_LIBRARY', id, pendingGrants)
      notify(`„${name.trim()}“ wurde angelegt.`, 'success')
      navigate(promptLibraryRoute(id))
    } catch (err) {
      setError(errorMessage(err, 'Die Prompt-Bibliothek konnte nicht angelegt werden'))
      setSubmitting(false)
    }
  }

  return (
    <WizardLayout
      object="Neue Prompt-Bibliothek"
      steps={STEPS}
      activeStep={activeStep}
      failed={nameCheck.error !== null || sharing.failed}
      createBlockedBy={missingCapability}
      error={error}
      footerNote={activeStep === STEP_SHARING ? sharing.pendingNote : null}
      footerSeparated={!wizard.isReview}
      submitting={submitting}
      createAnnouncement="Prompt-Bibliothek wird angelegt"
      onCancel={() => void handleCancel()}
      onBack={wizard.back}
      onNext={handleNext}
      onCreate={() => void handleCreate()}
    >
      {activeStep === 0 && (
        <AssetNameFields
          idPrefix="prompt-library-create"
          name={name}
          onNameChange={(next) => {
            nameCheck.clear()
            setName(next)
          }}
          nameError={nameCheck.error}
          nameInputRef={nameCheck.ref}
          description={description}
          onDescriptionChange={setDescription}
          namePlaceholder="z. B. Formulierungshilfen Referat 50"
        />
      )}
      {activeStep === STEP_SHARING && (
        <AssetSharingStep
          idPrefix="prompt-library-create"
          assetType="PROMPT_LIBRARY"
          sharing={sharing}
          intro="Eine Gruppe als Eigentümerin übersteht jeden Personalwechsel — für Prompts, die ein Referat gemeinsam pflegt, ist sie die haltbarere Wahl."
        />
      )}
      {wizard.isReview && (
        <WizardReview
          entries={assetCreationReview({
            name,
            description,
            ownerType: sharing.ownerType,
            selectedGroup: sharing.selectedGroup,
            pendingGrants,
            onChangeMasterData: () => changeAt(0),
            onChangeSharing: () => changeAt(STEP_SHARING),
          })}
        />
      )}
    </WizardLayout>
  )
}
