import WizardReview from '@/shared/ui/wizard/WizardReview'
import { SummaryValue } from './setup/SummaryRow'
import type { RowSummary } from './sourceCore/setupTypes'

export interface ReviewEntry {
  label: string
  value: RowSummary
  /** Absent for what cannot be changed from here. */
  onChange?: () => void
}

/**
 * The step „Prüfen“ before creation: every answer with its value as in the setup summaries, each
 * with „Ändern“ leading to the answer and back.
 */
export default function LibraryReviewStep({ entries }: { entries: ReviewEntry[] }) {
  return (
    <WizardReview
      entries={entries.map((entry) => ({
        label: entry.label,
        value: <SummaryValue summary={entry.value || null} />,
        onChange: entry.onChange,
      }))}
    />
  )
}
