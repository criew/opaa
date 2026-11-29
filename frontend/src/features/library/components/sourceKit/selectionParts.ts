import type { Crumb } from './selection'

/** The level an entry opens; a placeholder name stays marked, so it is never stored. */
export function crumbOf(entry: { key: string; name: string; placeholder?: boolean }): Crumb {
  return entry.placeholder
    ? { key: entry.key, name: entry.name, placeholder: true }
    : { key: entry.key, name: entry.name }
}

/** One line, cut off with an ellipsis, inside a flex row. */
export const ellipsis = {
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  minWidth: 0,
} as const
