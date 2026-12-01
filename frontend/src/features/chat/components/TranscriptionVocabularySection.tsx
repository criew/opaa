import { useCallback, useEffect, useRef, useState } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { apiFieldErrors } from '@/shared/api/apiErrorDetails'
import { useFeatureEnabled } from '@/shared/session/useFeatureEnabled'
import FormDialog from '@/shared/ui/dialog/FormDialog'
import FormField from '@/shared/ui/form/FormField'
import RowMenu from '@/shared/ui/RowMenu'
import AdminList, { ListText } from '@/shared/ui/list/AdminList'
import EmptyState from '@/shared/ui/states/EmptyState'
import LoadError from '@/shared/ui/states/LoadError'
import LoadingState from '@/shared/ui/states/LoadingState'
import { VOCABULARY_MAX_LENGTH } from '@/shared/ui/transcription/transcriptionSettings'
import { fontSize, formWidth } from '@/shared/theme/tokens'
import { errorMessage } from '@/shared/utils/errorMessage'
import {
  getMyTranscriptionVocabulary,
  updateMyTranscriptionVocabulary,
} from '../api/transcriptionApi'
import { joinVocabularyTerms, vocabularyTermError, vocabularyTerms } from './vocabularyTerms'

/**
 * The person's own vocabulary list for dictation, the tab „Spracheingabe“ of „Ihre Einstellungen“.
 * The page offers the tab while dictation is usable, and beyond that only while the person still
 * has a list to see and clear (`useVocabularyOffered`); the list is hers alone and goes with every
 * dictation after the installation's list.
 */
export default function TranscriptionVocabularySection() {
  const featureEnabled = useFeatureEnabled('speechInput')
  if (!featureEnabled) return null
  return <VocabularyList />
}

interface Editing {
  index: number
  value: string
  error?: string
}

/**
 * The terms as a list: add below the field, edit and remove per row. Every change is saved at
 * once; the API keeps the comma-separated text it always kept.
 */
function VocabularyList() {
  const [terms, setTerms] = useState<string[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [draftError, setDraftError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [removeError, setRemoveError] = useState<string | null>(null)
  // Every change sends the whole list; a second one before the first is answered would overwrite it.
  const savingRef = useRef(false)

  // State updates only in the promise's continuations (react-hooks/set-state-in-effect).
  const load = useCallback(
    () =>
      getMyTranscriptionVocabulary()
        .then((vocabulary) => {
          setTerms(vocabularyTerms(vocabulary))
          setLoadError(null)
        })
        .catch((err: unknown) => {
          setLoadError(errorMessage(err, 'Die Begriffsliste konnte nicht geladen werden.'))
        }),
    [],
  )

  useEffect(() => {
    void load()
  }, [load])

  /**
   * Saves the whole list; resolves to the error to show, or `undefined` once saved. The new row
   * shows the result, so success needs no popup.
   */
  async function save(next: string[]): Promise<string | undefined> {
    savingRef.current = true
    setSaving(true)
    try {
      const saved = await updateMyTranscriptionVocabulary(joinVocabularyTerms(next))
      setTerms(vocabularyTerms(saved))
      return undefined
    } catch (err: unknown) {
      return (
        apiFieldErrors(err)[0]?.message ??
        errorMessage(err, 'Die Begriffsliste konnte nicht gespeichert werden.')
      )
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  async function handleAdd() {
    if (terms === null || savingRef.current) return
    const term = draft.trim()
    const invalid = vocabularyTermError(terms, term)
    if (invalid) {
      setDraftError(invalid)
      return
    }
    const failed = await save([...terms, term])
    setDraftError(failed)
    // only the saved term is cleared; what was typed on meanwhile stays
    if (!failed) setDraft((current) => (current.trim() === term ? '' : current))
  }

  async function handleEdit() {
    if (terms === null || editing === null || savingRef.current) return
    const term = editing.value.trim()
    if (term === terms[editing.index]) {
      setEditing(null)
      return
    }
    const invalid = vocabularyTermError(terms, term, editing.index)
    if (invalid) {
      setEditing({ ...editing, error: invalid })
      return
    }
    const next = terms.map((other, position) => (position === editing.index ? term : other))
    const failed = await save(next)
    if (failed) setEditing({ ...editing, error: failed })
    else setEditing(null)
  }

  async function handleRemove(index: number) {
    if (terms === null || savingRef.current) return
    setRemoveError(null)
    const failed = await save(terms.filter((_, position) => position !== index))
    // stays at the list until the next attempt succeeds
    if (failed) setRemoveError(`„${terms[index]}“ konnte nicht entfernt werden: ${failed}`)
  }

  if (loadError) {
    return (
      <LoadError
        message="Die Begriffsliste konnte nicht geladen werden."
        detail={loadError}
        onRetry={() => void load()}
      />
    )
  }
  if (terms === null) return <LoadingState shape="rows" count={3} />

  const used = joinVocabularyTerms(terms).length

  return (
    <Box sx={{ maxWidth: formWidth.column }}>
      <Typography sx={{ fontSize: fontSize.text, color: 'text.secondary', mb: 3 }}>
        Begriffe aus Ihrer Arbeit, etwa Namen, Aktenzeichen oder Abkürzungen, erkennt die
        Spracheingabe mit dieser Liste besser. Nur Sie sehen sie.
      </Typography>

      <FormField
        id="settings-vocabulary-term"
        label="Begriff"
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value)
          setDraftError(undefined)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            void handleAdd()
          }
        }}
        placeholder="Grunderwerbsteuer"
        error={Boolean(draftError)}
        helperText={draftError ?? `${used} von ${VOCABULARY_MAX_LENGTH} Zeichen der Liste belegt.`}
        size="small"
        fullWidth
        action={
          <Button variant="outlined" onClick={() => void handleAdd()} loading={saving}>
            Hinzufügen
          </Button>
        }
      />

      <Box sx={{ mt: 3 }}>
        {terms.length === 0 ? (
          <EmptyState message="Noch keine Begriffe." />
        ) : (
          <AdminList
            label="Ihre Begriffe"
            rows={terms.map((term, index) => ({ term, index }))}
            rowKey={(row) => `${row.index}:${row.term}`}
            rowLabel={(row) => row.term}
            columns={[
              {
                id: 'term',
                head: 'Begriff',
                card: 'title',
                cell: (row) => <ListText>{row.term}</ListText>,
              },
            ]}
            rowActions={(row) => (
              <RowMenu
                name={row.term}
                disabled={saving}
                items={[
                  {
                    label: 'Bearbeiten',
                    onClick: () => setEditing({ index: row.index, value: row.term }),
                  },
                  { label: 'Entfernen', onClick: () => void handleRemove(row.index) },
                ]}
              />
            )}
          />
        )}
        {removeError && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {removeError}
          </Alert>
        )}
      </Box>

      {editing && (
        <FormDialog
          open
          title={`„${terms[editing.index]}“ bearbeiten`}
          submitLabel="Speichern"
          onSubmit={() => void handleEdit()}
          onClose={() => setEditing(null)}
          busy={saving}
          busyAnnouncement="Wird gespeichert"
        >
          <FormField
            id="settings-vocabulary-edit"
            label="Begriff"
            value={editing.value}
            onChange={(event) =>
              setEditing({ ...editing, value: event.target.value, error: undefined })
            }
            error={Boolean(editing.error)}
            helperText={editing.error}
            size="small"
            fullWidth
          />
        </FormDialog>
      )}
    </Box>
  )
}
