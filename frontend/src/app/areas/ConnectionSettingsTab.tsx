import Typography from '@mui/material/Typography'
import { ConnectionLogRetentionSection } from '@/features/audit'
import { ConnectionLifecycleSection, OutboundProxySection } from '@/features/connection'
import {
  FullSyncRhythmSection,
  PrivateStorageSection,
  SharedLibraryQuotaSection,
} from '@/features/library'
import { LinkTargetsSection } from '@/features/link-targets'
import { fontSize, readingWidth } from '@/shared/theme/tokens'

/**
 * The „Einstellungen“ tab of the connections area: installation-wide values outside any single
 * connection profile.
 */
export default function ConnectionSettingsTab() {
  return (
    <>
      <Typography
        sx={{ fontSize: fontSize.text, color: 'text.secondary', mb: 2.5, maxWidth: readingWidth }}
      >
        Diese Werte gelten für die ganze Installation, nicht für einen einzelnen Zugang.
      </Typography>
      <OutboundProxySection />
      <LinkTargetsSection />
      <SharedLibraryQuotaSection />
      <PrivateStorageSection />
      <FullSyncRhythmSection />
      <ConnectionLifecycleSection />
      <ConnectionLogRetentionSection />
    </>
  )
}
