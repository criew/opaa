import { describe, expect, it } from 'vitest'
import { passageTable } from './passageTable'

const ROWS = [
  'Blatt: Berechnung · Tabelle: Berechnung',
  '',
  'Position | Menge | Einzelpreis | Summe',
  'Fassade | 1 | 12.400,00 | 12.400,00',
  'Leuchten | 6 | 180,00 | 1.080,00',
].join('\n')

describe('passageTable', () => {
  it('reads a spreadsheet passage as head and rows', () => {
    expect(passageTable(ROWS, 'Blatt Berechnung · Zeilen 2–3')).toEqual({
      caption: null,
      head: ['Position', 'Menge', 'Einzelpreis', 'Summe'],
      rows: [
        ['Fassade', '1', '12.400,00', '12.400,00'],
        ['Leuchten', '6', '180,00', '1.080,00'],
      ],
    })
  })

  it('pads short rows to the widest one, so every row keeps its columns', () => {
    const text = 'Blatt: A · Tabelle: A\n\nName | Wert | Notiz\nnur Name\nB | 2'
    expect(passageTable(text, 'Blatt A · Zeilen 2–3')?.rows).toEqual([
      ['nur Name', '', ''],
      ['B', '2', ''],
    ])
  })

  // The index strips the passage's trailing whitespace, so a last row ending in empty cells ends
  // in " |" or " |  |" rather than in a full separator.
  it('keeps the empty last cells of the last row, which the index strips to a bare " |"', () => {
    const text = 'Blatt: A · Tabelle: A\n\nPosten | Satz | Betrag\nZuschuss | 50 % |\nGesamt |  |'
    expect(passageTable(text, 'Blatt A · Zeilen 2–3')?.rows).toEqual([
      ['Zuschuss', '50 %', ''],
      ['Gesamt', '', ''],
    ])
  })

  it('names a table whose title rows differ from its sheet', () => {
    const text =
      'Blatt: Haushalt · Tabelle: Haushalt 2026 – Stand: 01.03.\n\nKonto | Betrag\n4711 | 10'
    expect(passageTable(text, 'Blatt Haushalt · Zeile 4')?.caption).toBe(
      'Haushalt 2026 – Stand: 01.03.',
    )
  })

  it('reads a CSV passage without a sheet', () => {
    const text = 'Tabelle: fristenliste-2026\n\nAktenzeichen | Status\nWF-2026-014 | offen'
    expect(passageTable(text, 'Zeilen 2–2')).toEqual({
      caption: null,
      head: ['Aktenzeichen', 'Status'],
      rows: [['WF-2026-014', 'offen']],
    })
  })

  it('reads the passage of a too wide header as a head without rows', () => {
    const text = 'Blatt: A · Tabelle: A\n\nEins | Zwei | Drei'
    expect(passageTable(text, 'Blatt A · Kopfzeile 1')).toEqual({
      caption: null,
      head: ['Eins', 'Zwei', 'Drei'],
      rows: [],
    })
  })

  it('reads a sheet of a single row as one row without a head', () => {
    const text = 'Blatt: A · Tabelle: A\n\nnur | eine | Zeile'
    expect(passageTable(text, 'Blatt A · Zeile 1')).toEqual({
      caption: null,
      head: [],
      rows: [['nur', 'eine', 'Zeile']],
    })
  })

  it('leaves text of other formats alone, even with pipes or a "Tabelle:" line', () => {
    expect(passageTable(ROWS, 'Folie 3')).toBeNull()
    expect(passageTable(ROWS, null)).toBeNull()
    expect(passageTable('Tabelle: Übersicht\n\nA | B\n1 | 2', 'S. 4')).toBeNull()
    expect(passageTable('Fließtext mit | Strich', 'Zeilen 1–2')).toBeNull()
  })
})
