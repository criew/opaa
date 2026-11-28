import { useState } from 'react'
import { useNavigate } from 'react-router'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import FormField from '@/shared/ui/form/FormField'
import WizardLayout from '@/shared/ui/wizard/WizardLayout'
import WizardReview from '@/shared/ui/wizard/WizardReview'
import { useFieldError } from '@/shared/ui/wizard/useFieldError'
import { useWizardSteps } from '@/shared/ui/wizard/useWizardSteps'
import { STEP_MASTER_DATA, STEP_REVIEW } from '@/shared/ui/wizard/wizardSteps'
import {
  AssetSharingStep,
  applyPendingGrantsAfterCreation,
  responsibleRequest,
  sharingReview,
  useAssetSharing,
} from '@/features/asset'
import { useMyCapabilities } from '@/shared/session/useMyCapabilities'
import { capabilityMissingMessage } from '@/shared/utils/labels'
import { confirmAction } from '@/shared/stores/confirmStore'
import { notify } from '@/shared/stores/notificationStore'
import { CATALOG_ROUTE, agentRoute } from '@/shared/routes'
import { apiFieldErrors } from '@/shared/api/apiErrorDetails'
import { useAgentStore } from '../stores/agentStore'
import { fieldMessages } from '../components/fieldMessages'
import { NAME_MAX, NAME_PLACEHOLDER, PURPOSE_HELP, PURPOSE_MAX } from '../components/agentTexts'
import { errorMessage } from '@/shared/utils/errorMessage'

const ID = 'agent-create'
const STEPS = [STEP_MASTER_DATA, 'Freigaben', STEP_REVIEW] as const
const STEP_SHARING = 1

/**
 * The creation wizard of an agent: Stammdaten (name and purpose), Freigaben (owner and rights),
 * Prüfen. The agent starts empty - no instruction, no library, searching and reading as tools -
 * and is set up on its detail page.
 */
export default function AgentCreatePage() {
  const navigate = useNavigate()
  const create = useAgentStore((s) => s.createAgent)
  const { isMissing } = useMyCapabilities()

  const wizard = useWizardSteps(STEPS.length)
  const { activeStep } = wizard
  const [name, setName] = useState('')
  const nameCheck = useFieldError('Name fehlt')
  const [purpose, setPurpose] = useState('')
  const sharing = useAssetSharing()
  const { pendingGrants, responsibleDraft } = sharing
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const missingCapability = isMissing('CREATE_AGENT')
    ? capabilityMissingMessage('CREATE_AGENT')
    : null
  const isDirty = name.trim() !== '' || purpose.trim() !== '' || pendingGrants.length > 0

  async function handleCancel() {
    if (isDirty) {
      const confirmed = await confirmAction({
        question: 'Eingaben verwerfen?',
        consequence: 'Der Agent wird nicht angelegt; Ihre Eingaben gehen verloren.',
        confirmLabel: 'Verwerfen',
        tone: 'caution',
      })
      if (!confirmed) return
    }
    navigate(CATALOG_ROUTE)
  }

  function handleNext() {
    if (activeStep === 0 && !nameCheck.check(name.trim() !== '')) return
    if (activeStep === STEP_SHARING && !sharing.check(true)) return
    wizard.next()
  }

  function changeAt(step: number) {
    setError(null)
    wizard.changeAt(step)
  }

  async function handleCreate() {
    if (submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const id = await create({
        name: name.trim(),
        description: purpose.trim() || null,
        ownerType: sharing.ownerType,
        ownerId: sharing.ownerId,
        responsible: responsibleRequest(responsibleDraft),
      })
      await applyPendingGrantsAfterCreation('AGENT', id, pendingGrants)
      notify(`„${name.trim()}“ wurde angelegt.`, 'success')
      navigate(agentRoute(id))
    } catch (err) {
      // A refused field takes the server's word to its step and field; anything else stays here.
      const fromServer = fieldMessages(apiFieldErrors(err))
      if (fromServer.name) {
        wizard.setActiveStep(0)
        nameCheck.fail(fromServer.name)
      } else if (fromServer.ownerId) {
        wizard.setActiveStep(STEP_SHARING)
        sharing.groupCheck.fail(fromServer.ownerId)
      } else if (fromServer.responsible) {
        wizard.setActiveStep(STEP_SHARING)
        sharing.responsibleCheck.fail(fromServer.responsible)
      } else {
        setError(errorMessage(err, 'Der Agent konnte nicht angelegt werden.'))
      }
      wizard.returnToReviewNext()
      setSubmitting(false)
    }
  }

  return (
    <WizardLayout
      object="Neuer Agent"
      steps={STEPS}
      activeStep={activeStep}
      failed={nameCheck.error !== null || sharing.failed}
      createBlockedBy={missingCapability}
      error={error}
      footerNote={activeStep === STEP_SHARING ? sharing.pendingNote : null}
      footerSeparated={!wizard.isReview}
      submitting={submitting}
      createAnnouncement="Agent wird angelegt"
      onCancel={() => void handleCancel()}
      onBack={wizard.back}
      onNext={handleNext}
      onCreate={() => void handleCreate()}
    >
      {activeStep === 0 && (
        <>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Der Agent startet leer: ohne Auftrag, mit allem Wissen, das die aufrufende Person lesen
            darf, und mit den Werkzeugen Suchen und Lesen. Auftrag, Wissen und Ablauf richten Sie
            danach auf seiner Seite ein.
          </Typography>
          <Box>
            <FormField
              label="Name"
              id={`${ID}-name`}
              value={name}
              onChange={(e) => {
                nameCheck.clear()
                setName(e.target.value)
              }}
              placeholder={NAME_PLACEHOLDER}
              fullWidth
              required
              inputRef={nameCheck.ref}
              error={nameCheck.error !== null}
              helperText={nameCheck.error}
              slotProps={{ htmlInput: { maxLength: NAME_MAX } }}
            />
          </Box>
          <Box>
            <FormField
              label="Zweck"
              optional
              id={`${ID}-purpose`}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              multiline
              fullWidth
              helperText={PURPOSE_HELP}
              slotProps={{ htmlInput: { maxLength: PURPOSE_MAX } }}
            />
          </Box>
        </>
      )}
      {activeStep === STEP_SHARING && (
        <AssetSharingStep idPrefix={ID} assetType="AGENT" sharing={sharing} withResponsible />
      )}
      {wizard.isReview && (
        <WizardReview
          entries={[
            { label: 'Name', value: name.trim(), onChange: () => changeAt(0) },
            { label: 'Zweck', value: purpose.trim(), onChange: () => changeAt(0) },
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
