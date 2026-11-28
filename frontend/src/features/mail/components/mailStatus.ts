import type { MailSendResultResponse, MailSettingsResponse } from '@/shared/api/types'
import { formatDateTime } from '@/shared/utils/formatDate'

export type MailStatusKind = 'UNCONFIGURED' | 'DISABLED' | 'UNTESTED' | 'SUCCESS' | 'FAILURE'

export interface MailStatus {
  kind: MailStatusKind
  headline: string
  detail: string | null
}

/** German date and time of a backend timestamp, or `null` for one that was never set. */
export function formatMailTimestamp(value: string | null | undefined): string | null {
  if (!value) return null
  return formatDateTime(value)
}

/**
 * The status tile's reading of the last success and failure (ADR-0033, Entscheidung 10): the newer
 * timestamp decides. „Nicht konfiguriert" and „Versand ausgeschaltet" stay separate readings.
 */
export function mailStatusOf(settings: MailSettingsResponse): MailStatus {
  if (!settings.host) {
    return {
      kind: 'UNCONFIGURED',
      headline: 'Nicht konfiguriert',
      detail: 'Ohne SMTP-Server versendet opaa keine Einladungen und keine Rücksetzlinks.',
    }
  }
  if (!settings.enabled) {
    return {
      kind: 'DISABLED',
      headline: 'Versand ausgeschaltet',
      detail: 'Die Verbindung ist hinterlegt; es wird nichts versendet.',
    }
  }

  const success = settings.lastSuccessAt ? Date.parse(settings.lastSuccessAt) : null
  const failure = settings.lastFailureAt ? Date.parse(settings.lastFailureAt) : null

  if (success === null && failure === null) {
    return {
      kind: 'UNTESTED',
      headline: 'Konfiguriert, Test ausstehend',
      detail: 'Es wurde noch keine Nachricht über diese Verbindung versendet.',
    }
  }
  if (failure !== null && (success === null || failure > success)) {
    return {
      kind: 'FAILURE',
      headline: `Letzter Versand fehlgeschlagen am ${formatMailTimestamp(settings.lastFailureAt)}`,
      detail: settings.lastFailureReason ?? 'Das Backend hat keinen Grund gemeldet.',
    }
  }
  return {
    kind: 'SUCCESS',
    headline: `Letzter Versand erfolgreich am ${formatMailTimestamp(settings.lastSuccessAt)}`,
    detail: null,
  }
}

/** The German sentence for a send attempt - the outcome plus the backend's own reason. */
export function mailSendResultMessage(result: MailSendResultResponse): string {
  switch (result.outcome) {
    case 'SENT':
      return result.recipient
        ? `Die Testnachricht wurde an ${result.recipient} versendet.`
        : 'Die Testnachricht wurde versendet.'
    case 'SKIPPED':
      return `Es wurde nichts versendet: ${result.reason ?? 'SMTP ist nicht eingerichtet.'}`
    case 'FAILED':
      return `Der Versand ist fehlgeschlagen: ${result.reason ?? 'Das Backend hat keinen Grund gemeldet.'}`
  }
}

/** MUI severity for a send outcome - skipped is a hint, not a failure. */
export function mailSendResultSeverity(
  result: MailSendResultResponse,
): 'success' | 'warning' | 'error' {
  switch (result.outcome) {
    case 'SENT':
      return 'success'
    case 'SKIPPED':
      return 'warning'
    case 'FAILED':
      return 'error'
  }
}
