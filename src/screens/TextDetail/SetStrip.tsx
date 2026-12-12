import { useLiveQuery } from 'dexie-react-hooks'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Icon } from '@/components/icons/Icon'
import { ButtonLink } from '@/components/ui/Button'
import { db } from '@/db/schema'
import type { TextItem } from '@/db/types'
import { partsOfSet, partTopic } from '@/domain/text/sets'
import { cn } from '@/lib/cn'

/**
 * Where a part stands in its prayer (DECISIONS #144): *Part 3 of 14 · Against Witchcraft*, the previous and next part
 * a tap away, and every part listed — the way back to the library kept.
 */
export function SetStrip({ text, backTo }: { text: TextItem; backTo: string }) {
  const { t } = useTranslation()
  const key = text.set?.key
  const parts = useLiveQuery(async () => {
    if (!key) return []
    // Hidden parts stay out of the way, unless it is the one open now.
    const texts = await db.texts
      .where('lang')
      .equals(text.lang)
      .filter((other) => other.set?.key === key && (!other.archived || other.id === text.id))
      .toArray()
    const stats = await db.textStats.bulkGet(texts.map((other) => other.id))
    const said = new Set(texts.filter((_, index) => (stats[index]?.repetitions ?? 0) > 0).map((other) => other.id))
    return partsOfSet(texts, key).map((part) => ({ part, said: said.has(part.id) }))
  }, [key, text.lang, text.id])
  if (!text.set || !parts || parts.length < 2) return null

  const set = text.set
  const at = parts.findIndex(({ part }) => part.id === text.id)
  const previous = parts[at - 1]?.part
  const next = parts[at + 1]?.part
  const linkTo = (part: TextItem) => `/library/${encodeURIComponent(part.id)}`
  const state = { backTo }

  return (
    <section aria-label={t('sets.region')} className="mt-4 rounded-3xl border border-line bg-surface p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-gold-ink">
        <Icon name="stack" size={16} />
        <span>
          {t('sets.partOf', { part: set.part, parts: set.parts })} · {set.title}
        </span>
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {previous ? (
          <ButtonLink to={linkTo(previous)} state={state} replace variant="secondary" icon="caret-left">
            {t('sets.previousPart')}
          </ButtonLink>
        ) : (
          <span />
        )}
        {next && (
          // Secondary, like the way back: *Say it now* above is the page's one lit button (DECISIONS #161).
          <ButtonLink to={linkTo(next)} state={state} replace variant="secondary" iconEnd="caret-right">
            {t('sets.nextPart')}
          </ButtonLink>
        )}
      </div>
      <details className="group mt-2">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-primary [&::-webkit-details-marker]:hidden">
          {t('sets.allParts')}
          <Icon name="caret-down" size={16} className="transition-transform group-open:rotate-180" />
        </summary>
        <ol className="mt-1 divide-y divide-line rounded-2xl border border-line">
          {parts.map(({ part, said }) => {
            const current = part.id === text.id
            const body = (
              <>
                <span className="tabular w-6 shrink-0 text-right text-sm font-bold text-gold-ink">{part.set?.part}</span>
                <span className={cn('min-w-0 flex-1 font-serif text-lg leading-snug', current ? 'font-semibold text-ink' : 'text-ink-soft')}>
                  {partTopic(part.title, set)}
                </span>
                {said && <Icon name="check-circle" size={18} label={t('sets.saidMark')} className="shrink-0 text-ok" />}
              </>
            )
            return (
              <li key={part.id}>
                {current ? (
                  <span aria-current="page" className="flex min-h-11 items-center gap-3 bg-gold-soft/60 px-3 py-2">
                    {body}
                  </span>
                ) : (
                  <Link to={linkTo(part)} state={state} replace className="flex min-h-11 items-center gap-3 px-3 py-2 hover:bg-sunk">
                    {body}
                  </Link>
                )}
              </li>
            )
          })}
        </ol>
      </details>
    </section>
  )
}
