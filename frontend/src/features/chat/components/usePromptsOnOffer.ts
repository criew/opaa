import { useEffect, useState } from 'react'
import { featureEnabledIn, useAuthStore } from '@/shared/session/authStore'
import type { ChatActionSource } from './chatActions'

/**
 * Whether the '/' menu of the chat's space offers at least one prompt of a library associated
 * with the space. Only asked while the context tip about prompts can still show (tips
 * switched on, that tip unseen); otherwise false without a request. A failed load counts as none.
 */
const isPromptSource = (source: ChatActionSource) => source.id === 'prompts'

/**
 * Whether the '/' menu of the chat's space offers at least one prompt of a library associated
 * with the space. Only asked while the context tip about prompts can still show (tips
 * switched on, that tip unseen); otherwise false without a request. A failed load counts as none.
 */

export function usePromptsOnOffer(
  sources: readonly ChatActionSource[],
  spaceId: string | null,
  userName: string,
): boolean {
  const wanted = useAuthStore(
    (s) =>
      featureEnabledIn(s.features, 'quickTour') &&
      s.user?.tipsEnabled === true &&
      Array.isArray(s.user.seenTips) &&
      !s.user.seenTips.includes('PROMPTS'),
  )
  const [offer, setOffer] = useState<{ spaceId: string; sources: readonly ChatActionSource[] }>()
  const asking = wanted && spaceId !== null && sources.some(isPromptSource)

  useEffect(() => {
    if (!asking || spaceId === null) return
    let current = true
    void Promise.allSettled(
      sources.filter(isPromptSource).map((source) => source.load({ spaceId, userName })),
    ).then((results) => {
      const offered = results.some(
        (result) => result.status === 'fulfilled' && result.value.length > 0,
      )
      if (current && offered) setOffer({ spaceId, sources })
    })
    return () => {
      current = false
    }
  }, [asking, sources, spaceId, userName])

  return asking && offer?.spaceId === spaceId && offer.sources === sources
}
