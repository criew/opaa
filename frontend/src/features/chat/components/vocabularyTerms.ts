import { VOCABULARY_MAX_LENGTH } from '@/shared/ui/transcription/transcriptionSettings'

/**
 * The terms of a stored vocabulary list. The API keeps one comma-separated text; a list written as
 * an example sentence without commas is one term.
 */
export function vocabularyTerms(vocabulary: string): string[] {
  return vocabulary
    .split(',')
    .map((term) => term.trim())
    .filter((term) => term !== '')
}

/**
 * The stored form of the terms, as the backend measures it against the cap: separated by „, “,
 * or by a bare comma where that would pass the cap. A list that fits stays within it with any
 * term removed, also one written compactly elsewhere.
 */
export function joinVocabularyTerms(terms: readonly string[]): string {
  const readable = terms.join(', ')
  return readable.length > VOCABULARY_MAX_LENGTH ? terms.join(',') : readable
}

/**
 * Why `term` cannot stand in the list at `index` (a new term without index), or `undefined`: it is
 * empty, holds the separator, repeats another term or makes the list too long.
 */
export function vocabularyTermError(
  terms: readonly string[],
  term: string,
  index?: number,
): string | undefined {
  const value = term.trim()
  if (value === '') return 'Bitte einen Begriff eingeben.'
  if (value.includes(',')) return 'Ein Begriff enthält kein Komma. Tragen Sie Begriffe einzeln ein.'
  const others = terms.filter((_, position) => position !== index)
  if (others.some((other) => other.toLowerCase() === value.toLowerCase())) {
    return 'Diesen Begriff enthält die Liste schon.'
  }
  const next =
    index === undefined
      ? [...others, value]
      : terms.map((other, position) => (position === index ? value : other))
  if (joinVocabularyTerms(next).length > VOCABULARY_MAX_LENGTH) {
    return `Die Liste fasst höchstens ${VOCABULARY_MAX_LENGTH} Zeichen. Entfernen oder kürzen Sie zuerst einen Begriff.`
  }
  return undefined
}
