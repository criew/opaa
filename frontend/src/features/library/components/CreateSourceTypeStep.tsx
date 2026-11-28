import Box from '@mui/material/Box'
import type { SourceTypeKey } from '@/shared/api/types'
import { iconSize } from '@/shared/theme/tokens'
import ChoiceTileGroup from '@/shared/ui/choice/ChoiceTileGroup'
import LoadError from '@/shared/ui/states/LoadError'
import LoadingState from '@/shared/ui/states/LoadingState'
import { sourceTypeIcon as SourceTypeIcon } from '@/features/connection'
import { documentSourceTypeDescription } from './sources/sourceLabels'

interface CreateSourceTypeStepProps {
  loaded: boolean
  /** The source types could not be loaded; the step offers a retry instead of tiles. */
  failed: boolean
  onRetry: () => void
  shownTypes: SourceTypeKey[]
  value: SourceTypeKey
  onChange: (next: SourceTypeKey) => void
  displayNameOf: (type: SourceTypeKey) => string
  /** Why a tile cannot be chosen, `null` while it can. */
  missingFor: (type: SourceTypeKey) => string | null
}

/** The step „Quellart“ of the library wizard: one tile per offered source type. */
export default function CreateSourceTypeStep({
  loaded,
  failed,
  onRetry,
  shownTypes,
  value,
  onChange,
  displayNameOf,
  missingFor,
}: CreateSourceTypeStepProps) {
  return (
    <>
      {!loaded && !failed && <LoadingState shape="cards" count={4} />}

      {failed && (
        <Box sx={{ mb: 2 }}>
          <LoadError message="Die Quellarten konnten nicht geladen werden." onRetry={onRetry} />
        </Box>
      )}

      {loaded && !failed && shownTypes.length > 0 && (
        <ChoiceTileGroup<SourceTypeKey>
          aria-label="Quellart wählen"
          value={value}
          onChange={onChange}
          tiles={shownTypes.map((type) => ({
            value: type,
            label: displayNameOf(type),
            description: documentSourceTypeDescription(type),
            icon: <SourceTypeIcon sourceType={type} fontSize={iconSize.lg} />,
            disabledReason: missingFor(type),
          }))}
        />
      )}
    </>
  )
}
