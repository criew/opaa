import { useEffect, useState } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import FormField from '@/shared/ui/form/FormField'
import MenuItem from '@mui/material/MenuItem'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import type {
  BulkMetadataValueResponse,
  DocumentTypeVocabularyEntryResponse,
  LibraryMetadataFieldResponse,
  MetadataValueRequest,
} from '@/shared/api/types'
import {
  bulkSetDocumentMetadata,
  getDocumentTypeVocabulary,
  listLibraryMetadataFields,
} from '../../api/libraryMetadataApi'
import MetadataValueForm from './MetadataValueForm'
import {
  CORE_METADATA_FIELDS,
  coreMetadataFieldLabel,
  describeMetadataValue,
  isMetadataValueComplete,
  metadataValueRequestFor,
} from './metadataValues'
import FormDialog from '@/shared/ui/dialog/FormDialog'
import ViewDialog from '@/shared/ui/dialog/ViewDialog'
import { errorMessage } from '@/shared/utils/errorMessage'
import { useLoad } from '@/shared/hooks/useLoad'

interface BulkMetadataDialogProps {
  open: boolean
  onClose: () => void
  libraryId: string
  documentIds: string[]
  onDone: (result: BulkMetadataValueResponse) => void
}

type Step = 'form' | 'confirm' | 'result'

const NO_LIBRARY_FIELDS: LibraryMetadataFieldResponse[] = []

function documentCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'Dokument' : 'Dokumente'}`
}

// Sammelzuweisung - one field, one value, the person's own selection of documents. The
// decision is taken once and confirmed with the count; every document still gets its own
// "manuell" value and its own audit event.
export default function BulkMetadataDialog({
  open,
  onClose,
  libraryId,
  documentIds,
  onDone,
}: BulkMetadataDialogProps) {
  const [step, setStep] = useState<Step>('form')
  const [fieldKey, setFieldKey] = useState('document_type')
  const [value, setValue] = useState<MetadataValueRequest>({})
  const [vocabulary, setVocabulary] = useState<DocumentTypeVocabularyEntryResponse[]>([])
  const [error, setError] = useState<string | null>(null)
  const [valueMissing, setValueMissing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<BulkMetadataValueResponse | null>(null)
  // Captured when the assignment is sent: the parent may clear its selection on onDone while the
  // result step is still open, and the title must keep naming the count that was assigned.
  const [submittedCount, setSubmittedCount] = useState<number | null>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    getDocumentTypeVocabulary()
      .then((response) => {
        if (!cancelled) setVocabulary(response.items)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(errorMessage(err, 'Dokumentarten konnten nicht geladen werden'))
        }
      })
    return () => {
      cancelled = true
    }
  }, [open, libraryId])

  // The library's own fields are offered after the core fields; one being deleted takes no
  // new values. Without them the dialog still serves the core fields.
  const libraryFields =
    useLoad(
      open
        ? () =>
            listLibraryMetadataFields(libraryId).then((response) =>
              response.items.filter((item) => !item.deletionPending),
            )
        : null,
      [open, libraryId],
      { keepPrevious: true },
    ).data ?? NO_LIBRARY_FIELDS

  const libraryField = libraryFields.find((item) => item.documentFieldKey === fieldKey) ?? null
  const fieldLabel = libraryField?.label ?? coreMetadataFieldLabel(fieldKey)

  function handleClose() {
    if (submitting) return
    onClose()
  }

  async function handleAssign() {
    setError(null)
    setSubmitting(true)
    setSubmittedCount(documentIds.length)
    try {
      const response = await bulkSetDocumentMetadata(libraryId, {
        fieldKey,
        value: metadataValueRequestFor(fieldKey, value, libraryField),
        documentIds,
      })
      setResult(response)
      setStep('result')
      onDone(response)
    } catch (err) {
      setError(errorMessage(err, 'Sammelzuweisung fehlgeschlagen'))
      setStep('form')
    } finally {
      setSubmitting(false)
    }
  }

  const complete = isMetadataValueComplete(fieldKey, value, libraryField)

  const title = `Feld für ${documentCountLabel(submittedCount ?? documentIds.length)} setzen`
  const content = (
    <Stack spacing={2} sx={{ mt: 1 }}>
      {error && <Alert severity="error">{error}</Alert>}
      {step === 'form' && (
        <>
          <FormField
            select
            label="Feld"
            fullWidth
            value={fieldKey}
            onChange={(e) => {
              setFieldKey(String(e.target.value))
              setValue({})
              setValueMissing(false)
            }}
          >
            {CORE_METADATA_FIELDS.map((field) => (
              <MenuItem key={field.key} value={field.key}>
                {field.label}
              </MenuItem>
            ))}
            {libraryFields.map((field) => (
              <MenuItem key={field.documentFieldKey} value={field.documentFieldKey}>
                {field.label}
              </MenuItem>
            ))}
          </FormField>
          <MetadataValueForm
            fieldKey={fieldKey}
            value={value}
            onChange={(next) => {
              setValue(next)
              setValueMissing(false)
            }}
            vocabulary={vocabulary}
            libraryField={libraryField}
            error={valueMissing ? 'Bitte einen Wert angeben.' : undefined}
          />
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            Der Wert wird für jedes ausgewählte Dokument als „manuell" gesetzt und ersetzt dort den
            bisherigen Wert des Feldes.
          </Typography>
        </>
      )}
      {step === 'confirm' && (
        <Typography>
          {fieldLabel} = „{describeMetadataValue(fieldKey, value, vocabulary, libraryField)}" für{' '}
          {documentCountLabel(documentIds.length)} setzen?
        </Typography>
      )}
      {step === 'result' && result && (
        <Stack spacing={1}>
          <Alert severity="success">
            {result.updatedCount} {result.updatedCount === 1 ? 'Dokument' : 'Dokumente'}{' '}
            aktualisiert, {result.unchangedCount} unverändert.
          </Alert>
          {result.rejectedDocumentIds.length > 0 && (
            <Alert severity="warning">
              {result.rejectedDocumentIds.length}{' '}
              {result.rejectedDocumentIds.length === 1 ? 'Dokument wurde' : 'Dokumente wurden'}{' '}
              abgewiesen, weil sie nicht (mehr) zu dieser Bibliothek gehören.
            </Alert>
          )}
        </Stack>
      )}
    </Stack>
  )

  return (
    <>
      <ViewDialog open={open && step === 'result'} title={title} onClose={onClose}>
        {content}
      </ViewDialog>
      <FormDialog
        open={open && step !== 'result'}
        title={title}
        submitLabel={step === 'confirm' ? 'Zuweisen' : 'Weiter'}
        onSubmit={() => {
          if (step === 'confirm') void handleAssign()
          else if (complete) setStep('confirm')
          else setValueMissing(true)
        }}
        onClose={handleClose}
        busy={submitting}
        busyAnnouncement="Der Wert wird zugewiesen"
        secondaryAction={
          step === 'confirm' && (
            <Button variant="outlined" onClick={() => setStep('form')} disabled={submitting}>
              Zurück
            </Button>
          )
        }
      >
        {content}
      </FormDialog>
    </>
  )
}
