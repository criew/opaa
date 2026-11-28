import { useCallback, useEffect, useState } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import FormField from '@/shared/ui/form/FormField'
import Typography from '@mui/material/Typography'
import type { SharedLibraryQuotaResponse } from '@/shared/api/types'
import { getSharedLibraryQuota, updateSharedLibraryQuota } from '../api/sharedLibraryQuotaApi'
import { confirmAction } from '@/shared/stores/confirmStore'
import { notify } from '@/shared/stores/notificationStore'
import { formatFileSize } from '@/shared/utils/labels'
import PageSection from '@/shared/ui/PageSection'
import { DRAFT_PRECISION_BYTES, limitDraft, parseLimit } from '../utils/storageLimit'
import { formWidth } from '@/shared/theme/tokens'
import { formatNumber } from '@/shared/utils/formatDate'
import LoadError from '@/shared/ui/states/LoadError'
import LoadingState from '@/shared/ui/states/LoadingState'
import SettingValueRow from '@/shared/ui/settings/SettingValueRow'
import { errorMessage } from '@/shared/utils/errorMessage'

/** The limit in force in words; 0 is none. */
function currentText(quota: SharedLibraryQuotaResponse): string {
  const own = quota.ownQuotaBytes ?? null
  if (own === null) {
    return quota.capBytes === 0
      ? 'Es gilt keine Grenze je Bibliothek.'
      : `Es gilt die Obergrenze des Betriebs: ${formatFileSize(quota.capBytes)} je Bibliothek.`
  }
  if (quota.capBytes > 0 && own > quota.capBytes) {
    return `Die eigene Grenze von ${formatFileSize(own)} liegt über der Obergrenze des Betriebs; es gilt ${formatFileSize(quota.quotaBytes)} je Bibliothek.`
  }
  return quota.capBytes === 0
    ? `Es gilt eine eigene Grenze: ${formatFileSize(own)} je Bibliothek.`
    : `Es gilt eine eigene Grenze: ${formatFileSize(own)} je Bibliothek (Obergrenze des Betriebs: ${formatFileSize(quota.capBytes)}).`
}

/**
 * The typed limit, held to the upper limit of the operation; a limit above it by less than the
 * field can show is the upper limit itself.
 */
function validated(
  draft: string,
  current: SharedLibraryQuotaResponse,
): { bytes: number; error: string | null } {
  const capBytes = current.capBytes
  const parsed = parseLimit(draft, [current.ownQuotaBytes ?? 0, current.quotaBytes, capBytes])
  if (parsed.error === null && capBytes > 0 && parsed.bytes > capBytes) {
    if (parsed.bytes - capBytes <= DRAFT_PRECISION_BYTES) return { bytes: capBytes, error: null }
    return {
      bytes: 0,
      error: `Die Grenze darf die Obergrenze des Betriebs von ${formatFileSize(capBytes)} nicht überschreiten.`,
    }
  }
  return parsed
}

function QuotaForm({
  current,
  onSaved,
}: {
  current: SharedLibraryQuotaResponse
  onSaved: (saved: SharedLibraryQuotaResponse) => void
}) {
  const own = current.ownQuotaBytes ?? null
  const [draft, setDraft] = useState(current.quotaBytes === 0 ? '' : limitDraft(current.quotaBytes))
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  // an empty field is no error while it is being filled, only once „Speichern“ was pressed
  const [attempted, setAttempted] = useState(false)

  const parsed = validated(draft, current)
  const valid = parsed.error === null
  const changed = valid && parsed.bytes !== (own ?? current.quotaBytes)

  const showInvalid = draft.trim() !== '' || attempted

  async function save(next: number | null): Promise<boolean> {
    setBusy(true)
    setSaveError(null)
    try {
      const saved = await updateSharedLibraryQuota(next)
      onSaved(saved)
      notify(
        saved.ownQuotaBytes == null
          ? 'Für geteilte Bibliotheken gilt jetzt die Obergrenze des Betriebs.'
          : `Das Speicherkontingent geteilter Bibliotheken ist jetzt ${formatFileSize(saved.quotaBytes)} je Bibliothek.`,
        'success',
      )
      return true
    } catch (err: unknown) {
      setSaveError(errorMessage(err, 'Die Grenze konnte nicht gespeichert werden.'))
      return false
    } finally {
      setBusy(false)
    }
  }

  /** Whether the row may close: saved or unchanged. */
  async function handleSave(): Promise<boolean> {
    setAttempted(true)
    if (busy || !valid) return false
    if (!changed) return true
    const confirmed = await confirmAction({
      question: `Speicherkontingent geteilter Bibliotheken auf ${formatFileSize(parsed.bytes)} je Bibliothek ändern?`,
      consequence:
        'Die Grenze gilt für jede geteilte Bibliothek ab dem nächsten aufgenommenen Dokument. Gelöscht wird nichts: Eine Bibliothek, die schon mehr belegt, behält alle Dokumente und nimmt nichts mehr auf, bis sie darunter liegt. Die Änderung steht im Revisionsprotokoll.',
      confirmLabel: 'Ändern',
      tone: 'caution',
    })
    if (!confirmed) return false
    return save(parsed.bytes)
  }

  async function handleRemove() {
    if (busy) return
    const confirmed = await confirmAction({
      question: 'Eigene Grenze für geteilte Bibliotheken entfernen?',
      consequence:
        current.capBytes === 0
          ? 'Geteilte Bibliotheken nehmen dann ohne Grenze auf. Die Änderung steht im Revisionsprotokoll.'
          : `Es gilt dann die Obergrenze des Betriebs von ${formatFileSize(current.capBytes)}. Die Änderung steht im Revisionsprotokoll.`,
      confirmLabel: 'Entfernen',
      tone: 'caution',
    })
    if (!confirmed) return
    await save(null)
  }

  return (
    <SettingValueRow
      title="Grenze je Bibliothek"
      headingLevel="h3"
      value={current.quotaBytes === 0 ? 'unbegrenzt' : formatFileSize(current.quotaBytes)}
      onOpen={() => {
        setDraft(current.quotaBytes === 0 ? '' : limitDraft(current.quotaBytes))
        setSaveError(null)
        setAttempted(false)
      }}
      onSave={handleSave}
      editor={
        <FormField
          label="Grenze je Bibliothek (GB)"
          size="small"
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value)
            setSaveError(null)
          }}
          error={(!valid && showInvalid) || saveError !== null}
          helperText={
            saveError ??
            (showInvalid ? parsed.error : null) ??
            (current.capBytes > 0
              ? `Höchstens ${formatFileSize(current.capBytes)}, die Obergrenze des Betriebs.`
              : 'Der Betrieb hat keine Obergrenze gesetzt.')
          }
          numeric
          slotProps={{ htmlInput: { inputMode: 'decimal' } }}
          sx={{ maxWidth: formWidth.column }}
        />
      }
    >
      {own !== null && (
        <Button variant="text" size="small" disabled={busy} onClick={() => void handleRemove()}>
          Eigene Grenze entfernen
        </Button>
      )}
    </SettingValueRow>
  )
}

/**
 * The house-wide storage quota of every shared library, below the upper limit the operation sets,
 * and how many shared libraries already occupy more. Private libraries have their own section.
 */
export default function SharedLibraryQuotaSection() {
  const [quota, setQuota] = useState<SharedLibraryQuotaResponse | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const load = useCallback(
    () =>
      getSharedLibraryQuota()
        .then((loaded) => {
          setQuota(loaded)
          setLoadError(null)
        })
        .catch((err: unknown) => {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Das Speicherkontingent geteilter Bibliotheken konnte nicht geladen werden.',
          )
        }),
    [],
  )

  useEffect(() => {
    void load()
  }, [load])

  return (
    <PageSection
      title="Speicher geteilter Bibliotheken"
      description="Die hausweite Grenze je geteilter Bibliothek. Der Betrieb legt eine Obergrenze fest, darunter entscheidet die Systemverwaltung."
    >
      {loadError ? (
        <LoadError
          message="Das Speicherkontingent konnte nicht geladen werden."
          detail={loadError}
          onRetry={() => void load()}
        />
      ) : quota === null ? (
        <LoadingState shape="lines" count={2} />
      ) : (
        <>
          <Typography variant="body2" sx={{ mb: 2 }} data-testid="shared-library-quota-current">
            {currentText(quota)}
          </Typography>
          <QuotaForm
            key={`${quota.quotaBytes}-${quota.ownQuotaBytes ?? 'none'}`}
            current={quota}
            onSaved={setQuota}
          />
          {quota.librariesOverQuota > 0 && (
            <Alert severity="warning" sx={{ mt: 2 }} data-testid="shared-library-quota-over">
              {quota.librariesOverQuota === 1
                ? `1 geteilte Bibliothek belegt schon mehr als ${formatFileSize(quota.quotaBytes)}. Sie behält alle Dokumente und nimmt erst wieder etwas auf, wenn sie darunter liegt.`
                : `${formatNumber(quota.librariesOverQuota)} geteilte Bibliotheken belegen schon mehr als ${formatFileSize(quota.quotaBytes)}. Sie behalten alle Dokumente und nehmen erst wieder etwas auf, wenn sie darunter liegen.`}
            </Alert>
          )}
        </>
      )}
    </PageSection>
  )
}
