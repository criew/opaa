/** A passage of a spreadsheet (XLSX, ODS, CSV) read back into its cells. */
export interface PassageTable {
  /** The table's own name from its title rows; `null` where it only repeats the sheet. */
  caption: string | null
  /** The header row the index repeats in every passage; empty for a sheet of a single row. */
  head: string[]
  /** The data rows, each padded to the widest row of the passage. */
  rows: string[][]
}

/** The Fundort the tabular format writes: optional sheet, then header row or row range. */
const TABULAR_LOCATION = /^(?:Blatt .+ · )?(?:Kopfzeile \d+|Zeilen? \d+(?:–\d+)?)$/
/** The context line the tabular format puts above every passage. */
const CONTEXT_LINE = /^(?:Blatt: (.+?) · )?Tabelle: (.+)$/
/** Between two cells of a row, as the index joins them (`TableText.CELL_SEPARATOR`). */
const CELL_SEPARATOR = ' | '

/**
 * Reads a Textfassung passage of the tabular format back into head and rows: context line, blank
 * line, header row, data rows, cells joined by " | ". Any other passage - another Fundort or text
 * not in that shape - yields `null` and stays text. A cell that itself holds " | " or a line
 * break cannot be told apart from the separators and splits.
 */
export function passageTable(
  text: string,
  location: string | null | undefined,
): PassageTable | null {
  if (!location || !TABULAR_LOCATION.test(location)) return null
  const lines = text.split('\n')
  const context = CONTEXT_LINE.exec(lines[0] ?? '')
  if (!context || lines[1] !== '') return null
  const body = lines.slice(2).filter((line) => line.trim() !== '')
  if (body.length === 0) return null

  // the index strips trailing whitespace, so a row ending in empty cells ends in a bare " |"
  const cells = body.map((line) => (line.endsWith(' |') ? `${line} ` : line).split(CELL_SEPARATOR))
  const width = Math.max(...cells.map((row) => row.length))
  const padded = cells.map((row) => [...row, ...Array<string>(width - row.length).fill('')])
  const headerOnly = location.includes('Kopfzeile')
  const singleRow = !headerOnly && padded.length === 1
  const [sheet, table] = [context[1], context[2]]
  return {
    caption: sheet !== undefined && table !== sheet ? table : null,
    head: singleRow ? [] : padded[0],
    rows: singleRow ? padded : padded.slice(1),
  }
}
