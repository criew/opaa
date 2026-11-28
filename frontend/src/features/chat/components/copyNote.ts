import { formatDate } from '@/shared/utils/formatDate'

/**
 * The note appended to a copied answer: branding notice, product name and answer date. No model
 * name, which would reveal the configuration. Visible text, not a machine-readable marking.
 */
export function copyNote(notice: string, productName: string, answeredAt: Date): string {
  const date = formatDate(answeredAt)
  return `${plainNoteText(notice)} – ${plainNoteText(productName)}, ${date}`
}

/**
 * Drops direction controls (U+202A–202E, U+2066–2069, U+200E/F, U+061C) and tag characters
 * (U+E0000–E007F) and blanks out breaks and controls, so pasted text cannot be reordered, hidden
 * or split. The PDF export applies the same rule.
 */
export function plainNoteText(text: string): string {
  return Array.from(text.replace(/[\r\n\u2028\u2029]+/g, ' '))
    .filter((char) => !isDroppedFromNote(char.codePointAt(0) ?? 0))
    .join('')
    .trim()
}

function isDroppedFromNote(code: number): boolean {
  return (
    code <= 0x1f ||
    (code >= 0x7f && code <= 0x9f) ||
    code === 0x61c ||
    code === 0x200e ||
    code === 0x200f ||
    (code >= 0x202a && code <= 0x202e) ||
    (code >= 0x2066 && code <= 0x2069) ||
    (code >= 0xe0000 && code <= 0xe007f)
  )
}
