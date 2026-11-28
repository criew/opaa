import { useEffect, useState } from 'react'
import { getMyCapabilities } from './capabilityApi'
import type { Capability } from '../api/types'

interface UseMyCapabilitiesResult {
  /** `null` until the answer is in - neither "held" nor "missing" is known before that. */
  capabilities: Capability[] | null
  /** Known to lack the capability; `false` while loading or after a failure, so the backend
   *  answers. */
  isMissing: (capability: Capability) => boolean
}

/**
 * The caller's Anlegerechte, loaded once per mount, so creation dialogs can explain a missing
 * right (ADR-0036, Entscheidung 5). Never replaces the backend check (`CAPABILITY_REQUIRED`).
 */
export function useMyCapabilities(): UseMyCapabilitiesResult {
  const [capabilities, setCapabilities] = useState<Capability[] | null>(null)

  useEffect(() => {
    let active = true
    void getMyCapabilities()
      .then((held) => {
        if (active) setCapabilities(held)
      })
      .catch(() => {
        if (active) setCapabilities(null)
      })
    return () => {
      active = false
    }
  }, [])

  return {
    capabilities,
    isMissing: (capability) => capabilities !== null && !capabilities.includes(capability),
  }
}
