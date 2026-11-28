import { useCallback, useRef, useState } from 'react'
import type { LlmModelDiscoveryResponse } from '@/shared/api/types'
import { errorMessage } from '@/shared/utils/errorMessage'

export type DiscoveryState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; response: LlmModelDiscoveryResponse }
  | { status: 'rejected'; message: string }

/**
 * The model list of one endpoint at a time, fetched by `fetchModels` (the administration's or the
 * installation's discovery; keep it stable across renders). Only the answer to the latest request
 * counts: a slower answer to an earlier address never overwrites the list of the current one.
 */
export function useModelDiscovery<R>(
  fetchModels: (request: R) => Promise<LlmModelDiscoveryResponse>,
) {
  const [state, setState] = useState<DiscoveryState>({ status: 'idle' })
  const latest = useRef(0)

  const discover = useCallback(
    async (request: R) => {
      const ticket = ++latest.current
      setState({ status: 'loading' })
      try {
        const response = await fetchModels(request)
        if (ticket === latest.current) setState({ status: 'done', response })
      } catch (err) {
        if (ticket === latest.current) {
          setState({
            status: 'rejected',
            message: errorMessage(err, 'Die Modelle konnten nicht abgerufen werden.'),
          })
        }
      }
    },
    [fetchModels],
  )

  const reset = useCallback(() => {
    latest.current++
    setState({ status: 'idle' })
  }, [])

  const models = state.status === 'done' ? state.response.models : []
  return { state, models, discover, reset }
}
