import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Icon } from '@/components/icons/Icon'
import { DiffLegend, DiffWords } from '@/components/speech/DiffView'
import { Chip } from '@/components/ui/Chip'
import type { RecitationRow } from '@/db/types'
import { reviewSentence } from '@/domain/session/recitation'
import { cn } from '@/lib/cn'

interface RecitationReviewProps {
  recitation: RecitationRow
  /** What the card is called: the prayer's title (a session's summary) or when it was said (a text's page). */
  heading: 'title' | 'when'
  open?: boolean
}

/**
 * One recitation of the prayer review (DECISIONS #148): every sentence drawn from what was heard on its last try —
 * words said, said differently (dotted), left out (struck), misheard (→ heard) and, under gentle checking, words of
 * one's own in grey, never as mistakes. A chip narrows it to the sentences with a slip.
 */
export function RecitationReview({ recitation, heading, open = false }: RecitationReviewProps) {
  const { t, i18n } = useTranslation()
  const [onlySlips, setOnlySlips] = useState(false)
  const ownWords = recitation.checking === 'gentle'
  const reviews = useMemo(
    () => recitation.sentences.map((sentence) => ({ sentence, review: reviewSentence(sentence, recitation.lang, recitation.checking) })),
    [recitation],
  )
  const slipped = (review: (typeof reviews)[number]['review']) => review.skipped || review.slips > 0
  const slips = reviews.reduce((sum, { review }) => sum + review.slips, 0)
  const added = reviews.reduce((sum, { review }) => sum + (review.ownWords ? review.added : 0), 0)
  const shown = onlySlips ? reviews.filter(({ review }) => slipped(review)) : reviews
  const when = new Intl.DateTimeFormat(i18n.language, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(
    recitation.endedAt,
  )
  const meta = [
    heading === 'title' ? t('review.sentences', { count: reviews.length }) : recitation.title,
    slips > 0 ? t('review.slips', { count: slips }) : t('review.noSlips'),
    ownWords && added > 0 ? t('review.ownWords', { count: added }) : undefined,
  ].filter((item): item is string => !!item)

  return (
    <details open={open} className="group card overflow-hidden" data-recitation={recitation.id}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <Icon name={slips > 0 ? 'feather' : 'check-circle'} size={22} className={cn('shrink-0', slips > 0 ? 'text-gold-ink' : 'text-ok')} />
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-lg leading-tight font-semibold text-ink">{heading === 'title' ? recitation.title : when}</span>
          <span className="mt-0.5 block text-[0.8rem] font-medium text-ink-soft">{meta.join(' · ')}</span>
        </span>
        <Icon name="caret-down" size={18} className="shrink-0 text-ink-soft transition-transform group-open:rotate-180" />
      </summary>

      <div className="border-t border-line px-4 pt-3 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <DiffLegend ownWords={ownWords} />
          {slips > 0 && (
            <Chip pressed={onlySlips} onClick={() => setOnlySlips((value) => !value)}>
              {t('review.onlySlips')}
            </Chip>
          )}
        </div>
        {shown.length === 0 ? (
          <p className="mt-3 text-sm text-ink-soft">{t('review.noneSlipped')}</p>
        ) : (
          <ol className="mt-3 space-y-3">
            {shown.map(({ sentence, review }, index) => (
              <li key={index} className={cn('rounded-2xl px-3 py-2', slipped(review) ? 'bg-sunk' : '')}>
                <p className="font-serif text-lg leading-relaxed">
                  <DiffWords parts={review.parts} ownWords={review.ownWords} />
                </p>
                {(review.skipped || sentence.tries > 1) && (
                  <p className="mt-1 flex flex-wrap gap-x-3 text-xs font-semibold text-ink-soft">
                    {review.skipped && <span className="text-gold-ink">{t('review.skipped')}</span>}
                    {sentence.tries > 1 && <span>{t('review.tries', { count: sentence.tries })}</span>}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </details>
  )
}

/** Said when reviews cannot be kept: they are what was said, kept only with transcripts on. */
export function ReviewNeedsTranscripts() {
  const { t } = useTranslation()
  return (
    <p className="rounded-2xl bg-sunk px-4 py-3 text-sm text-ink-soft">
      {t('review.transcriptsOff')}{' '}
      <Link to="/settings?section=speech" className="font-semibold text-primary underline underline-offset-4">
        {t('review.openSettings')}
      </Link>
    </p>
  )
}
