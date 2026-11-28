import { plainMessage } from '../sourceCore/plainMessage'
import type { BrowseResult } from './selection'

/**
 * The line above an incomplete listing, null for a complete one: with entries the list was cut
 * („Liste unvollständig.“ plus reason); without entries the source refused and its reason says why.
 */
export function incompleteNote(result: BrowseResult): string | null {
  if (result.complete) return null
  const reason = result.message ? plainMessage(result.message) : ''
  if (result.entries.length === 0 && reason) return reason
  return reason ? `Liste unvollständig. ${reason}` : 'Liste unvollständig.'
}
