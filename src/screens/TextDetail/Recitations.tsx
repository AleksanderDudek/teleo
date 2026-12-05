import { useLiveQuery } from 'dexie-react-hooks'
import { useTranslation } from 'react-i18next'
import { RecitationReview, ReviewNeedsTranscripts } from '@/components/review/RecitationReview'
import type { TextItem } from '@/db/types'
import { recitationsOfText } from '@/services/recitations'
import { useAppSettings } from '@/stores/settings'

/**
 * *Your last five times* (DECISIONS #148): the times the whole text was said, newest first, each as it was heard. With
 * transcripts off and none kept, how to get them; nothing for a Bible reading or a text never said in full.
 */
export function Recitations({ text }: { text: TextItem }) {
  const { t } = useTranslation()
  const app = useAppSettings()
  const recitations = useLiveQuery(() => recitationsOfText(text.id), [text.id])
  if (!recitations || text.source === 'bible') return null
  if (recitations.length === 0 && app.saveTranscripts) return null

  return (
    <section aria-labelledby="recitations-heading" className="mt-8">
      <h2 id="recitations-heading" className="text-2xl font-semibold">
        {t('review.lastTimes')}
      </h2>
      {recitations.length > 0 ? (
        <>
          <p className="mt-1 mb-3 text-sm text-ink-soft">{t('review.lastTimesHint')}</p>
          <div className="space-y-3">
            {recitations.map((recitation) => (
              <RecitationReview key={recitation.id} recitation={recitation} heading="when" />
            ))}
          </div>
        </>
      ) : (
        <div className="mt-3">
          <ReviewNeedsTranscripts />
        </div>
      )}
    </section>
  )
}
