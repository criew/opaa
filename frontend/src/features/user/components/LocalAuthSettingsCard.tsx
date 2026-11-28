import { useEffect, useState } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import FormControlLabel from '@mui/material/FormControlLabel'
import Switch from '@mui/material/Switch'
import Typography from '@mui/material/Typography'
import SectionHead from '@/shared/ui/SectionHead'
import type { LocalAuthSettingsResponse, LocalAuthSettingsUpdateRequest } from '@/shared/api/types'
import { confirmAction } from '@/shared/stores/confirmStore'
import { notify } from '@/shared/stores/notificationStore'
import { useUserAdminStore } from '../stores/userAdminStore'
import FormField from '@/shared/ui/form/FormField'
import PageSection from '@/shared/ui/PageSection'
import LoadError from '@/shared/ui/states/LoadError'
import LoadingState from '@/shared/ui/states/LoadingState'
import { useRecentLoginGate } from '@/shared/session/useRecentLoginGate'
import { LOCAL_AUTH_SETTINGS_CONFIRM_PURPOSE, localUserErrorMessage } from './localUserLabels'
import { fontSize, formWidth } from '@/shared/theme/tokens'
import SettingsForm from '@/shared/ui/settings/SettingsForm'
import {
  type RulesDraft,
  draftOf,
  parseDomains,
  requestOf,
  DOMAIN_REQUIRED_HINT,
  ineffectiveReason,
  limitsAreFactoryOnly,
} from './localAuthRules'
import { LockoutField, LinkFlowSwitch, SmtpStatusLine } from './LocalAuthFields'

export const DISABLE_LOCAL_ACCOUNTS_CONSEQUENCE =
  'Reguläre lokale Konten können sich ab sofort nicht mehr anmelden, und ihre laufenden Sitzungen ' +
  'enden sofort. Lokale Systemverwalter bleiben angemeldet und können sich weiter über ' +
  '/login/system anmelden – das ist der Weg zurück in eine Installation ohne funktionierenden ' +
  'Identitätsanbieter. Die Konten und ihre Rechte bleiben erhalten.'

export const SELF_REGISTRATION_CONSEQUENCE =
  'Die Registrierung ist danach ein öffentlich erreichbares Formular. Es gilt nur für die unten ' +
  'eingetragenen Adress-Domänen, die Rate-Limits der Anmeldung greifen, jedes Konto wird mit dem ' +
  'Pflicht-Ablaufdatum und dem Anlagegrund „Selbstregistrierung“ erzeugt. Das Einschalten ist ein ' +
  'Protokollereignis und nach der Dienstvereinbarung mitbestimmungspflichtig.'

export const PUBLIC_BASE_URL_HINT =
  'Nicht einschaltbar, solange die Umgebungsvariable OPAA_PUBLIC_BASE_URL nicht gesetzt ist – ' +
  'ohne sie gibt es keinen Link, den jemand sehen könnte.'

/**
 * The head card of the user management (ADR-0033 Entscheidungen 4 and 10): the three switches of
 * the local login, the rules and periods, and the state of mail sending. Switches take effect at
 * once (one PUT per toggle), the rules via „Speichern".
 */
export default function LocalAuthSettingsCard() {
  const settings = useUserAdminStore((s) => s.settings)
  const isLoading = useUserAdminStore((s) => s.isLoadingSettings)
  const isSaving = useUserAdminStore((s) => s.isSavingSettings)
  const loadError = useUserAdminStore((s) => s.settingsError)
  const loadSettings = useUserAdminStore((s) => s.loadSettings)
  const saveSettings = useUserAdminStore((s) => s.saveSettings)

  /**
   * `null` follows the server: the rules derive from the response until a field is touched, and
   * return to `null` after every save so the form shows what was saved.
   */
  const [edited, setEdited] = useState<RulesDraft | null>(null)
  // A switch reports beside the switches, the rules form under its footer (guidelines 5.16).
  const [error, setError] = useState<{ text: string; from: 'switch' | 'form' } | null>(null)
  const gate = useRecentLoginGate(LOCAL_AUTH_SETTINGS_CONFIRM_PURPOSE)
  const draft = edited ?? (settings ? draftOf(settings) : null)

  useEffect(() => {
    void loadSettings()
  }, [loadSettings])

  if (isLoading && !settings) {
    return (
      <Box sx={{ mb: 3 }}>
        <LoadingState shape="block" />
      </Box>
    )
  }
  if (!settings || !draft) {
    return (
      <Box sx={{ mb: 3 }}>
        <LoadError
          message="Die Einstellungen der lokalen Anmeldung konnten nicht geladen werden."
          detail={loadError}
          onRetry={() => void loadSettings()}
        />
      </Box>
    )
  }

  const domains = parseDomains(draft.domains)

  /** `discardDraft` only where the draft was saved, so a switch click keeps typed rules. */
  async function persist(
    request: LocalAuthSettingsUpdateRequest,
    success: (saved: LocalAuthSettingsResponse) => string,
    discardDraft = false,
    afterConfirmation = false,
  ) {
    const from = discardDraft ? 'form' : 'switch'
    setError(null)
    try {
      const saved = await saveSettings(request)
      gate.settled()
      if (discardDraft) setEdited(null)
      notify(success(saved), 'success')
    } catch (err) {
      const refused = gate.refusal(
        err,
        () => void persist(request, success, discardDraft, true),
        afterConfirmation,
      )
      if (refused === null) {
        setError({
          text: localUserErrorMessage(err, 'Die Einstellung konnte nicht gespeichert werden.'),
          from,
        })
      } else if (refused) {
        setError({ text: refused, from })
      }
    }
  }

  /**
   * A switch click saves the **server state** plus its own change, never the rules draft.
   * `overrides` may carry the domain list, the precondition of the self-registration switch.
   */
  function saveSwitch(
    overrides: Partial<LocalAuthSettingsUpdateRequest>,
    success: (saved: LocalAuthSettingsResponse) => string,
  ) {
    void persist(requestOf(settings!, draftOf(settings!), overrides), success)
  }

  async function toggleEnabled(next: boolean) {
    if (
      !next &&
      !(await confirmAction({
        question: 'Lokale Anmeldung ausschalten?',
        consequence: DISABLE_LOCAL_ACCOUNTS_CONSEQUENCE,
        confirmLabel: 'Ausschalten',
        tone: 'caution',
      }))
    ) {
      return
    }
    saveSwitch({ enabled: next }, (saved) =>
      next
        ? 'Die lokale Anmeldung ist eingeschaltet.'
        : `Die lokale Anmeldung ist abgeschaltet. ${
            saved.revokedSessions === 1
              ? '1 lokales Konto hat seine Sitzung verloren.'
              : `${saved.revokedSessions ?? 0} lokale Konten haben ihre Sitzung verloren.`
          }`,
    )
  }

  async function toggleSelfRegistration(next: boolean) {
    if (next && domains.length === 0) {
      setError({ text: DOMAIN_REQUIRED_HINT, from: 'switch' })
      return
    }
    if (
      next &&
      !(await confirmAction({
        question: 'Selbstregistrierung einschalten?',
        consequence: SELF_REGISTRATION_CONSEQUENCE,
        confirmLabel: 'Einschalten',
        tone: 'caution',
      }))
    ) {
      return
    }
    saveSwitch(
      // The domain list travels only when switching on.
      next
        ? { selfRegistrationEnabled: true, selfRegistrationAllowedDomains: domains }
        : { selfRegistrationEnabled: false },
      () =>
        next
          ? 'Die Selbstregistrierung ist eingeschaltet.'
          : 'Die Selbstregistrierung ist abgeschaltet.',
    )
  }

  function togglePasswordReset(next: boolean) {
    saveSwitch({ passwordResetEnabled: next }, () =>
      next ? '„Passwort vergessen" ist eingeschaltet.' : '„Passwort vergessen" ist abgeschaltet.',
    )
  }

  function saveRules() {
    if (settings!.selfRegistrationEnabled && domains.length === 0) {
      setError({ text: DOMAIN_REQUIRED_HINT, from: 'form' })
      return
    }
    void persist(
      requestOf(settings!, draft!),
      () => 'Die Regeln der lokalen Anmeldung wurden gespeichert.',
      true,
    )
  }

  const baseUrlMissing = !settings.publicBaseUrlConfigured

  return (
    <PageSection title="Lokale Anmeldung">
      {baseUrlMissing && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {PUBLIC_BASE_URL_HINT}
        </Alert>
      )}
      {error?.from === 'switch' && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error.text}
        </Alert>
      )}

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
          columnGap: 3,
          rowGap: 0.5,
          mb: 1.5,
        }}
      >
        <FormControlLabel
          control={
            <Switch
              checked={settings.enabled}
              disabled={isSaving}
              onChange={(e) => void toggleEnabled(e.target.checked)}
            />
          }
          label="Lokale Anmeldung aktiv"
        />
        <LinkFlowSwitch
          label="Selbstregistrierung"
          checked={settings.selfRegistrationEnabled}
          disabled={isSaving}
          lockedHint={
            baseUrlMissing && !settings.selfRegistrationEnabled ? PUBLIC_BASE_URL_HINT : null
          }
          ineffectiveHint={
            settings.selfRegistrationEnabled
              ? ineffectiveReason(settings, parseDomains(draftOf(settings).domains))
              : null
          }
          onChange={(next) => void toggleSelfRegistration(next)}
        />
        <LinkFlowSwitch
          label="Passwort vergessen"
          checked={settings.passwordResetEnabled}
          disabled={isSaving}
          lockedHint={
            baseUrlMissing && !settings.passwordResetEnabled ? PUBLIC_BASE_URL_HINT : null
          }
          ineffectiveHint={settings.passwordResetEnabled ? ineffectiveReason(settings) : null}
          onChange={togglePasswordReset}
        />
      </Box>

      <SmtpStatusLine />

      <Box sx={{ mt: 4 }}>
        <SectionHead id="local-auth-rules-head" component="h3">
          Regeln und Fristen
        </SectionHead>
        <SettingsForm
          aria-labelledby="local-auth-rules-head"
          onSave={saveRules}
          busy={isSaving}
          dirty={edited !== null}
          onDiscard={() => setEdited(null)}
          result={
            error?.from === 'form' && (
              <Alert severity="error" onClose={() => setError(null)}>
                {error.text}
              </Alert>
            )
          }
        >
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: '1fr',
              rowGap: 2,
              maxWidth: formWidth.column,
            }}
          >
            <Box>
              <FormField
                label="Adress-Domänen der Selbstregistrierung"
                id="local-auth-domains"
                fullWidth
                size="small"
                value={draft.domains}
                placeholder="stadt.example, amt.example"
                onChange={(e) => setEdited({ ...draft, domains: e.target.value })}
                helperText="Komma- oder leerzeichengetrennt. Pflicht für die Selbstregistrierung; leer bedeutet, dass sich niemand registrieren kann."
              />
            </Box>
            {(
              [
                ['passwordMinLength', 'Mindestlänge des Passworts', '8 bis 64 Zeichen'],
                ['defaultExpiryDays', 'Vorbelegtes Ablaufdatum (Tage)', 'Vorschlag beim Anlegen'],
                ['inactiveDays', 'Sperre nach Inaktivität (Tage)', 'mindestens 30'],
                ['invitationTokenTtlHours', 'Einladungslink gültig (Stunden)', '1 bis 720'],
                ['resetTokenTtlMinutes', 'Rücksetzlink gültig (Minuten)', '1 bis 1440'],
              ] as Array<[keyof RulesDraft, string, string]>
            ).map(([field, label, help]) => (
              <Box key={field}>
                <FormField
                  label={label}
                  id={`local-auth-${field}`}
                  fullWidth
                  size="small"
                  type="number"
                  value={draft[field]}
                  onChange={(e) => setEdited({ ...draft, [field]: e.target.value })}
                  helperText={help}
                />
              </Box>
            ))}
          </Box>
          <SectionHead component="h3">Sperre nach Fehlversuchen</SectionHead>
          <Typography sx={{ fontSize: fontSize.meta, color: 'text.secondary', mb: 1.5 }}>
            Gilt ab dem nächsten Fehlversuch; eine laufende Sperre behält ihr Ende. Die Grenzen legt
            der Betrieb fest, abschalten lässt sich die Sperre nicht.
            {limitsAreFactoryOnly(settings) && (
              <>
                {' '}
                Ab Werk lässt der Betrieb nur strengere Werte zu als die Werkseinstellung; lockern
                geht erst, wenn er OPAA_AUTH_LOCAL_LOCKOUT_MAX_ATTEMPTS oder
                OPAA_AUTH_LOCAL_LOCKOUT_MIN_DURATION weiter setzt.
              </>
            )}
          </Typography>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: '1fr',
              rowGap: 2,
              maxWidth: formWidth.column,
            }}
          >
            <LockoutField
              id="local-auth-lockoutMaxAttempts"
              label="Fehlversuche bis zur Sperre"
              value={draft.lockoutMaxAttempts}
              stored={settings.storedLockoutMaxAttempts}
              inForce={settings.lockoutMaxAttempts}
              factory={settings.defaultLockoutMaxAttempts}
              factoryInForce={Math.min(
                settings.defaultLockoutMaxAttempts,
                settings.lockoutMaxAttemptsLimit,
              )}
              range={`1 bis ${settings.lockoutMaxAttemptsLimit}`}
              resetLabel="Fehlversuche auf die Werkseinstellung setzen"
              disabled={isSaving}
              onChange={(value) => setEdited({ ...draft, lockoutMaxAttempts: value })}
            />
            <LockoutField
              id="local-auth-lockoutDurationMinutes"
              label="Dauer der Sperre (Minuten)"
              value={draft.lockoutDurationMinutes}
              stored={settings.storedLockoutDurationMinutes}
              inForce={settings.lockoutDurationMinutes}
              factory={settings.defaultLockoutDurationMinutes}
              factoryInForce={Math.min(
                Math.max(
                  settings.defaultLockoutDurationMinutes,
                  settings.minLockoutDurationMinutes,
                ),
                settings.maxLockoutDurationMinutes,
              )}
              range={`${settings.minLockoutDurationMinutes} bis ${settings.maxLockoutDurationMinutes} Minuten`}
              resetLabel="Dauer der Sperre auf die Werkseinstellung setzen"
              disabled={isSaving}
              onChange={(value) => setEdited({ ...draft, lockoutDurationMinutes: value })}
            />
          </Box>
          <Typography sx={{ fontSize: fontSize.meta, color: 'text.secondary', mt: 1.5 }}>
            Sehr strenge Werte sperren auch das Notanker-Konto der Systemverwaltung entsprechend
            lange. Schützen lässt es sich mit OPAA_LOCAL_ADMIN_ALLOWED_CIDRS; entsperren kann es
            eine andere Systemverwaltung oder der Betrieb mit OPAA_LOCAL_ADMIN_RESET=force.
          </Typography>
        </SettingsForm>
      </Box>
      {gate.dialog}
    </PageSection>
  )
}
