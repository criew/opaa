import ExtensionIcon from '@mui/icons-material/Extension'
import UploadFileIcon from '@mui/icons-material/UploadFile'
import type { SourceTypeKey } from '@/shared/api/types'
import { sourceTypeEntry } from './sourceTypeDirectory'
import { iconSize } from '@/shared/theme/tokens'

/**
 * The one icon per source type, shared by detail header and wizard tile. Always decorative; an
 * unregistered type gets a neutral icon.
 */
export default function SourceTypeIcon({
  sourceType,
  fontSize = iconSize.lg,
}: {
  sourceType: SourceTypeKey | undefined
  fontSize?: number
}) {
  const sx = { fontSize }
  if (sourceType === undefined) return <UploadFileIcon sx={sx} />
  const Icon = sourceTypeEntry(sourceType)?.Icon ?? ExtensionIcon
  return <Icon sx={sx} />
}
