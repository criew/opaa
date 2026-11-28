import type { MouseEvent } from 'react'

/**
 * Where a row leads: a route, or a panel or dialog the page opens. With `href` the page still
 * opens the target itself, and the row is a real link that a new tab can follow. With `expanded`
 * the row opens its own detail below itself (`rowDetail`) and says so to assistive technology.
 */
export type RowTarget = { to: string } | { onOpen: () => void; href?: string; expanded?: boolean }

const INTERACTIVE =
  'a, button, input, select, textarea, label, [role="button"], [role="checkbox"], [tabindex="0"]'

/**
 * A click anywhere on the row follows the row's link. Not counted: a control inside the row, the
 * row's open details, and an element of a menu or dialog that only bubbles through React's tree
 * from a portal. A focusable ancestor of the row, such as the scroll region, is not a control.
 */
export function followRowLink(event: MouseEvent<HTMLElement>) {
  const target = event.target as HTMLElement
  const row = event.currentTarget
  if (!row.contains(target)) return
  const control = target.closest(INTERACTIVE)
  if (control !== null && row.contains(control) && control !== row) return
  const detail = target.closest('[data-row-detail]')
  if (detail !== null && row.contains(detail)) return
  row.querySelector<HTMLElement>('[data-row-link]')?.click()
}
