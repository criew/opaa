import { getMyCapabilities } from './capabilityApi'
import type { Capability } from '../api/types'
import { useLoad } from '../hooks/useLoad'

interface UseMyCapabilitiesResult {
  /** `null` until the answer is in - neither "held" nor "missing" is known before that. */
  capabilities: Capability[] | null
  /** Known to lack the capability; `false` while loading or after a failure, so the backend
   *  answers. */
  isMissing: (capability: Capability) => boolean
  /** The answer failed; neither "held" nor "missing" is known, the backend answers the attempt. */
  failed: boolean
}

/**
 * The caller's Anlegerechte, loaded once per mount, so creation dialogs can explain a missing
 * right (ADR-0036, Entscheidung 5). Never replaces the backend check (`CAPABILITY_REQUIRED`).
 */
export function useMyCapabilities(): UseMyCapabilitiesResult {
  const { data, error } = useLoad(getMyCapabilities, [])
  const capabilities = data ?? null

  return {
    capabilities,
    isMissing: (capability) => capabilities !== null && !capabilities.includes(capability),
    failed: error !== null,
  }
}
