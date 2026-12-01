import { useLayoutEffect, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import { fontSize, fontWeight } from '@/shared/theme/tokens'
import type { PassageTable } from '../../utils/passageTable'
import { dataTableSx } from './styles'

interface PassageTableViewProps {
  table: PassageTable
  /** The passage's Fundort („Blatt Berechnung · Zeilen 2–6“), the name of the scroll area. */
  location: string
}

/**
 * A spreadsheet passage of the Textfassung as a table in the look of the CSV original. The mark
 * of a cited passage lies on the block around it, so the table stays transparent. Cells keep
 * their words and figures whole; a table wider than the paper scrolls sideways, and only then is
 * its frame a named, focusable region a keyboard can scroll.
 */
export default function PassageTableView({ table, location }: PassageTableViewProps) {
  const frameRef = useRef<HTMLDivElement | null>(null)
  const [overflows, setOverflows] = useState(false)

  useLayoutEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const measure = () => setOverflows(frame.scrollWidth > frame.clientWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(frame)
    // the table grows on its own (fonts loaded, cells reflowed) while the frame keeps its width
    if (frame.firstElementChild) observer.observe(frame.firstElementChild)
    return () => observer.disconnect()
  }, [table])

  return (
    <Box
      ref={frameRef}
      {...(overflows ? { role: 'region', 'aria-label': `Tabelle ${location}`, tabIndex: 0 } : {})}
      sx={{ overflowX: 'auto' }}
    >
      <Box
        component="table"
        sx={{
          ...dataTableSx,
          // the passage block breaks long words; a cell must not, or the table never overflows
          wordBreak: 'normal',
          overflowWrap: 'normal',
          '& caption': {
            captionSide: 'top',
            textAlign: 'left',
            fontSize: fontSize.meta,
            fontWeight: fontWeight.medium,
            color: 'text.secondary',
            pb: 0.5,
          },
        }}
      >
        {table.caption && <caption>{table.caption}</caption>}
        {table.head.length > 0 && (
          <thead>
            <tr>
              {table.head.map((cell, index) => (
                <th key={index} scope="col">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {table.rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, index) => (
                <td key={index}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </Box>
    </Box>
  )
}
