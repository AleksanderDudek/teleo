import { useLiveQuery } from 'dexie-react-hooks'
import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/icons/Icon'
import { IntentionView } from '@/components/intention/IntentionView'
import { ProgressRing } from '@/components/ui/Progress'
import { db } from '@/db/schema'
import { clockLabel } from '@/domain/session/ownWordsTimer'
import { sentenceCase } from '@/lib/sentenceCase'

/**
 * A place in the prayer for one's own words (DECISIONS #181): what to speak about, and the time taken — counted up, so
 * it never hurries anyone. The microphone is off, and the screen says so.
 */
export function OwnWordsStage({ prompt, seconds, maxSeconds, experimentId }: { prompt: string; seconds: number; maxSeconds: number; experimentId?: string }) {
  const { t } = useTranslation()
  // Every moment of an experiment shows what it prays for (DECISIONS #189): the words and photographs, to read through.
  const intentionId = useLiveQuery(async () => (experimentId ? (await db.experiments.get(experimentId))?.intentionId : undefined), [experimentId])
  return (
    <div data-testid="own-words" className="flex w-full flex-col items-center gap-5 text-center animate-rise">
      <p className="rubric">{t('ownWords.rubric')}</p>
      <p className="scripture mandorla w-full px-2 py-[18px]">{sentenceCase(prompt)}</p>
      <IntentionView intentionId={intentionId} />
      <ProgressRing value={Math.min(seconds, maxSeconds)} max={maxSeconds} size={128} stroke={8} label={t('ownWords.time')}>
        <span aria-hidden data-testid="own-words-time" className="tabular text-3xl leading-none font-semibold">
          {clockLabel(seconds)}
        </span>
      </ProgressRing>
      <p className="max-w-sm text-sm text-ink-soft">{t('ownWords.upTo', { time: clockLabel(maxSeconds) })}</p>
      <p className="flex max-w-sm items-start gap-2 text-left text-sm font-medium text-ink-soft">
        <Icon name="microphone-slash" size={18} className="mt-px shrink-0 text-gold-ink" />
        {t('ownWords.private')}
      </p>
    </div>
  )
}
