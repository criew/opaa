import Box from '@mui/material/Box'
import Switch from '@mui/material/Switch'
import Typography from '@mui/material/Typography'
import { useAuthStore } from '@/shared/session/authStore'
import { useFeatureEnabled } from '@/shared/session/useFeatureEnabled'
import { notify } from '@/shared/stores/notificationStore'
import { fontSize } from '@/shared/theme/tokens'
import { TextAction } from '@/shared/ui/DetailSection'
import SectionHead from '@/shared/ui/SectionHead'
import ValueRow from '@/shared/ui/ValueRow'
import { useStartQuickTour } from './quickTourActions'
import { resetSeenTips, setTipsEnabled, useTipsOffered } from './tipActions'

const meta = (text: string) => (
  <Typography sx={{ fontSize: fontSize.text, color: 'text.secondary' }}>{text}</Typography>
)

/**
 * „Hilfe beim Einstieg“ in the general settings: the switch of the context tips, the quick tour
 * and the reset of the seen tips. Absent while the quick tour is switched off; the tip rows are
 * absent with an older backend that knows no tips.
 */
export default function StartupHelpSection() {
  const quickTour = useFeatureEnabled('quickTour')
  const tipsOffered = useTipsOffered()
  const tipsEnabled = useAuthStore((s) => s.user?.tipsEnabled === true)
  const seenCount = useAuthStore((s) => s.user?.seenTips?.length ?? 0)
  const startQuickTour = useStartQuickTour()
  if (!quickTour) return null

  return (
    <Box component="section" sx={{ mt: 5 }}>
      <SectionHead>Hilfe beim Einstieg</SectionHead>
      {tipsOffered && (
        <ValueRow
          title="Tipps anzeigen"
          headingLevel="h3"
          titleWidth="wide"
          value={meta(
            'Kurze Hinweise, wenn etwas zum ersten Mal auftaucht – etwa Belege nach der ersten Antwort.',
          )}
          action={
            <Switch
              checked={tipsEnabled}
              onChange={(event) => {
                setTipsEnabled(event.target.checked).catch(() =>
                  notify(
                    'Die Einstellung „Tipps anzeigen“ konnte nicht gespeichert werden.',
                    'error',
                  ),
                )
              }}
              slotProps={{ input: { 'aria-label': 'Tipps anzeigen' } }}
              sx={{ my: -1 }}
            />
          }
        />
      )}
      <ValueRow
        title="Rundgang"
        headingLevel="h3"
        titleWidth="wide"
        value={meta('Drei Schritte: Arbeitsbereich, Fragen, Chats.')}
        action={<TextAction onClick={startQuickTour}>Rundgang starten</TextAction>}
      />
      {tipsOffered && (
        <ValueRow
          title="Gesehene Tipps"
          headingLevel="h3"
          titleWidth="wide"
          value={meta('Alle Tipps erscheinen wieder, je einmal.')}
          action={
            <TextAction
              disabled={seenCount === 0}
              onClick={() => {
                resetSeenTips().then(
                  () => notify('Alle Tipps erscheinen wieder.', 'success'),
                  () => notify('Die Tipps konnten nicht zurückgesetzt werden.', 'error'),
                )
              }}
            >
              Tipps zurücksetzen
            </TextAction>
          }
        />
      )}
    </Box>
  )
}
