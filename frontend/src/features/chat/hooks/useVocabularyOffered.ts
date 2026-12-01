import { getMyTranscriptionVocabulary, getTranscriptionAvailability } from '../api/transcriptionApi'
import { useLoad } from '@/shared/hooks/useLoad'
import { useFeatureEnabled } from '@/shared/session/useFeatureEnabled'

/**
 * Whether „Ihre Einstellungen“ offers the own vocabulary list of speech input: the feature is on
 * and dictation is usable, or the person still has a list she can see and clear. `undefined`
 * until known; a failed load counts as offered, so the list shows the error.
 */
export function useVocabularyOffered(): boolean | undefined {
  const featureEnabled = useFeatureEnabled('speechInput')
  const { data, error } = useLoad(
    featureEnabled
      ? async () => {
          const availability = await getTranscriptionAvailability()
          if (availability.available) return true
          return (await getMyTranscriptionVocabulary()).trim() !== ''
        }
      : null,
    [featureEnabled],
  )
  if (!featureEnabled) return false
  return error ? true : data
}
