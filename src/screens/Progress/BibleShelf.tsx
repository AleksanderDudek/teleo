import { useTranslation } from 'react-i18next'
import { BIBLE_BOOKS, BIBLE_SECTIONS } from '@/domain/bible/books'
import { bibleBookMetric, type GlobalMetric } from '@/domain/gamification'
import { cn } from '@/lib/cn'

/**
 * The 66 book achievements as a bookshelf (DECISIONS #165): each book a chip, filled as far as it is read and gilded
 * once finished, grouped by the divisions of the canon. Sixty-six rows would bury the rest of the Bible achievements.
 */
export function BibleShelf({ global }: { global: Record<GlobalMetric, number> }) {
  const { t } = useTranslation()
  const percent = (book: (typeof BIBLE_BOOKS)[number]) => Math.min(100, Math.max(0, global[bibleBookMetric(book)] ?? 0))
  const finished = BIBLE_BOOKS.filter((book) => percent(book) >= 100).length
  return (
    <section aria-labelledby="bible-shelf" className="rounded-2xl bg-surface p-3">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
        <h4 id="bible-shelf" className="font-serif text-lg font-semibold">
          {t('progress.shelfHeading')}
        </h4>
        <span className="tabular text-sm text-ink-soft">{t('progress.shelfCount', { count: finished, total: BIBLE_BOOKS.length })}</span>
      </div>
      <div className="space-y-3">
        {BIBLE_SECTIONS.map((section) => {
          const done = section.books.filter((book) => percent(book) >= 100).length
          return (
            <div key={section.id}>
              <p className="text-xs font-semibold text-ink-soft">
                {t(`bible.sections.${section.id}`)}
                <span className="tabular ml-2 font-medium text-ink-faint">
                  {done}/{section.books.length}
                </span>
              </p>
              <ul className="mt-1 flex flex-wrap gap-1.5">
                {section.books.map((book) => {
                  const share = percent(book)
                  const read = share >= 100
                  const name = t(`bible.books.${book}`)
                  return (
                    <li
                      key={book}
                      aria-label={t('progress.shelfBook', { book: name, percent: share })}
                      className={cn(
                        'relative overflow-hidden rounded-full border px-2.5 py-0.5 text-xs font-medium',
                        read ? 'border-gold bg-gold-soft text-gold-ink' : 'border-line text-ink-soft',
                      )}
                    >
                      {!read && share > 0 && <span aria-hidden className="absolute inset-y-0 left-0 bg-primary/15" style={{ width: `${share}%` }} />}
                      <span aria-hidden className="relative">
                        {name}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>
    </section>
  )
}
