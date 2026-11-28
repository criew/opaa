import { notify } from '../stores/notificationStore'

/**
 * Copies a value and says so (guidelines 5.9). Every failure ends in the same sentence with a
 * manual way out, never a silent no-op that would lose e.g. a generated password.
 */
export async function copyToClipboard(value: string, what: string): Promise<void> {
  try {
    if (!navigator.clipboard) throw new Error('Clipboard API unavailable')
    await navigator.clipboard.writeText(value)
    notify(`${what} kopiert.`, 'success')
  } catch {
    notify(`${what} konnte nicht kopiert werden – bitte manuell markieren.`, 'error')
  }
}
