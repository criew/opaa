import { getMyCapabilities } from './capabilityApi'
import type { Capability } from '../api/types'
import { useLoad } from '../hooks/useLoad'

interface UseMyCapabilitiesResult {
  /** `null` until the answer is in - neither "held" nor "missing" is known before that. */
  capabilities: Capability[] | null
  /**
   * Whether the caller is known to lack the capability. Deliberately not the negation of "holds
   * it": while the answer is still outstanding - or after a failed load - this is `false`, so the
   * dialog behaves exactly as it did before this hook existed and lets the backend answer.
   */
  isMissing: (capability: Capability) => boolean
}

/**
 * The caller's own Anlegerechte, loaded once per mount. The creation dialogs use it to *explain* a
 * missing right instead of hiding the button (ADR-0036, Entscheidung 5); it never replaces the
 * backend check, which evaluates the capability per request and refuses with the code
 * `CAPABILITY_REQUIRED`.
 */
export function useMyCapabilities(): UseMyCapabilitiesResult {
  const capabilities = useLoad(getMyCapabilities, []).data ?? null

  return {
    capabilities,
    isMissing: (capability) => capabilities !== null && !capabilities.includes(capability),
  }
}
