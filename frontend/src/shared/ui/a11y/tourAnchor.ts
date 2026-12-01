/**
 * Marks the elements the quick tour and the context tips point at. Tour and tips live in the
 * application shell, the elements in the shell and in the themes; these attributes are their only
 * contract, so labels and styling stay free to change without breaking either.
 */
export const TOUR_ANCHOR_ATTRIBUTE = 'data-tour-anchor'

/** The elements a station of the quick tour or a context tip can explain. */
export type TourAnchorName =
  | 'chat-input'
  | 'space-knowledge'
  | 'filter'
  | 'prompts'
  | 'attach'
  | 'dictate'
  | 'chats'
  | 'spaces'
  | 'catalog'
  | 'notifications'
  | 'admin'
  | 'menu'
  | 'citation'

/** Spread onto the element a station explains: `<Box {...tourAnchor('spaces')}>`. */
export function tourAnchor(name: TourAnchorName): Record<typeof TOUR_ANCHOR_ATTRIBUTE, string> {
  return { [TOUR_ANCHOR_ATTRIBUTE]: name }
}

/**
 * The rendered element for `name`; one with a layout box wins over a hidden copy, e.g. the rail
 * kept mounted in the closed drawer.
 */
export function findTourAnchor(name: TourAnchorName): HTMLElement | null {
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>(`[${TOUR_ANCHOR_ATTRIBUTE}="${name}"]`),
  )
  return candidates.find((element) => element.getClientRects().length > 0) ?? candidates[0] ?? null
}

/** Puts the caret into the chat's question field, where every way out of the tour ends. */
export function focusChatInput(): void {
  findTourAnchor('chat-input')
    ?.querySelector<HTMLTextAreaElement>('textarea:not([aria-hidden="true"])')
    ?.focus()
}

export const TIP_TRIGGER_ATTRIBUTE = 'data-tip-trigger'

/** Situations on screen that make a context tip relevant. */
export type TipTriggerName = 'answer-without-sources' | 'unread-notifications' | 'space-prompts'

/** Spread onto the element whose presence makes a tip relevant. */
export function tipTrigger(name: TipTriggerName): Record<typeof TIP_TRIGGER_ATTRIBUTE, string> {
  return { [TIP_TRIGGER_ATTRIBUTE]: name }
}

/** Whether `name` is on screen right now. */
export function hasTipTrigger(name: TipTriggerName): boolean {
  return Array.from(
    document.querySelectorAll<HTMLElement>(`[${TIP_TRIGGER_ATTRIBUTE}="${name}"]`),
  ).some((element) => element.getClientRects().length > 0)
}

export const TIPS_WAIT_ATTRIBUTE = 'data-tips-wait'

/** Spread onto an element while it is busy (an answer being written): no tip shows meanwhile. */
export function tipsWait(): Record<typeof TIPS_WAIT_ATTRIBUTE, string> {
  return { [TIPS_WAIT_ATTRIBUTE]: '' }
}
