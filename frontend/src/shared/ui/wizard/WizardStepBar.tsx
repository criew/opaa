import Box from '@mui/material/Box'
import visuallyHidden from '@mui/utils/visuallyHidden'
import { fontSize } from '../../theme/tokens'

interface WizardStepBarProps {
  steps: readonly string[]
  active: number
}

/**
 * The wizard step bar: a numbered list on a hairline, the active step emphasised with an accent
 * underline. Below `sm` only the active step shows its name; "n · name" stays accessible
 * (WCAG 1.4.10).
 */
export default function WizardStepBar({ steps, active }: WizardStepBarProps) {
  return (
    <Box
      component="ol"
      sx={{
        display: 'flex',
        listStyle: 'none',
        m: 0,
        mb: 3.5,
        p: 0,
        fontSize: fontSize.meta,
        borderBottom: 1,
        borderColor: 'divider',
      }}
    >
      {steps.map((step, index) => (
        <Box
          component="li"
          key={step}
          aria-current={index === active ? 'step' : undefined}
          sx={{
            pr: { xs: 1.5, sm: 2.25 },
            pl: index === 0 ? 0 : { xs: 1.5, sm: 2.25 },
            pb: 1.25,
            color: index === active ? 'text.primary' : 'text.secondary',
            fontWeight: index === active ? 500 : 400,
            borderBottom: index === active ? 2 : 0,
            borderColor: 'primary.main',
            mb: index === active ? '-1px' : 0,
            whiteSpace: 'nowrap',
            position: 'relative',
          }}
        >
          {index === active ? (
            `${index + 1} · ${step}`
          ) : (
            <>
              <Box
                component="span"
                sx={(theme) => ({ [theme.breakpoints.down('sm')]: visuallyHidden })}
              >
                {`${index + 1} · ${step}`}
              </Box>
              <Box component="span" aria-hidden sx={{ display: { xs: 'inline', sm: 'none' } }}>
                {index + 1}
              </Box>
            </>
          )}
        </Box>
      ))}
    </Box>
  )
}
