import { useCallback, useEffect, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { apiFieldErrors } from '@/shared/api/apiErrorDetails'
import { notify } from '@/shared/stores/notificationStore'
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
 * Shown whenever the operation offers speech input, also while the endpoint is down, so the person
 * can always see and clear the list; it is hers alone and goes with every dictation after the
 * installation's list.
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

  /** Saves the whole list; resolves to the error to show, or `undefined` once saved. */
  async function save(next: string[], success: string): Promise<string | undefined> {
    setSaving(true)
    try {
      const saved = await updateMyTranscriptionVocabulary(joinVocabularyTerms(next))
      setTerms(vocabularyTerms(saved))
      notify(success, 'success')
      return undefined
    } catch (err: unknown) {
      return (
        apiFieldErrors(err)[0]?.message ??
        errorMessage(err, 'Die Begriffsliste konnte nicht gespeichert werden.')
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleAdd() {
    if (terms === null || saving) return
    const term = draft.trim()
    const invalid = vocabularyTermError(terms, term)
    if (invalid) {
      setDraftError(invalid)
      return
    }
    const failed = await save([...terms, term], `„${term}“ wurde hinzugefügt.`)
    setDraftError(failed)
    if (!failed) setDraft('')
  }

  async function handleEdit() {
    if (terms === null || editing === null) return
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
    const failed = await save(next, `„${term}“ wurde gespeichert.`)
    if (failed) setEditing({ ...editing, error: failed })
    else setEditing(null)
  }

  async function handleRemove(index: number) {
    if (terms === null) return
    const term = terms[index]
    const failed = await save(
      terms.filter((_, position) => position !== index),
      `„${term}“ wurde entfernt.`,
    )
    if (failed) notify(failed, 'error')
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
            rowKey={(row) => row.term.toLowerCase()}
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
