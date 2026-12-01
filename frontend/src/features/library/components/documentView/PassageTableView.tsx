import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { fontSize, fontWeight } from '@/shared/theme/tokens'
import type { PassageTable } from '../../utils/passageTable'
import { dataTableSx } from './styles'

/**
 * A spreadsheet passage of the Textfassung as a table in the look of the CSV original. The mark
 * of a cited passage lies on the block around it, so the table stays transparent; a wide table
 * scrolls sideways inside the paper.
 */
export default function PassageTableView({ table }: { table: PassageTable }) {
  return (
    <Box>
      {table.caption && (
        <Typography
          sx={{ fontSize: fontSize.meta, fontWeight: fontWeight.medium, color: 'text.secondary' }}
        >
          {table.caption}
        </Typography>
      )}
      <Box role="region" aria-label="Tabelle" tabIndex={0} sx={{ overflowX: 'auto' }}>
        <Box component="table" sx={{ ...dataTableSx, whiteSpace: 'normal' }}>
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
    </Box>
  )
}
