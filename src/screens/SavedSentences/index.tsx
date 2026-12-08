import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { StarButton } from '@/components/favorites/StarButton'
import { Icon, type IconName } from '@/components/icons/Icon'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { db } from '@/db/schema'
import type { SavedSentenceRow } from '@/db/types'
import { composeDraft, groupByText, moveItem, type SentenceGroup } from '@/domain/favorites/sentences'
import { useSavedSentences } from '@/hooks/useFavorites'
import { cn } from '@/lib/cn'
import { forgetSavedSentence, keepSavedSentence } from '@/services/favorites'
import { useAppSettings } from '@/stores/settings'
import { toast } from '@/stores/ui'

const BACK_HERE = { backTo: '/library/sentences' }

function SmallButton({ icon, label, onClick, disabled }: { icon: IconName; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="grid size-11 shrink-0 place-items-center rounded-full text-ink-soft transition-colors hover:bg-sunk active:bg-sunk disabled:opacity-30"
    >
      <Icon name={icon} size={20} />
    </button>
  )
}

/**
 * Favourite sentences (DECISIONS #154): the sentences starred on the texts' pages, by text, and the place an own prayer
 * is put together from them — tapped in the order they are to be prayed, set in order in a sheet, opened in the editor.
 */
export default function SavedSentences() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const app = useAppSettings()
  const saved = useSavedSentences(app.uiLang)
  const [chosen, setChosen] = useState<string[]>([])
  const [composing, setComposing] = useState(false)

  const textIds = useMemo(() => [...new Set((saved ?? []).map((row) => row.textId))], [saved])
  /** The texts' titles now; a deleted text is named by the title kept with its sentences. */
  const titles = useLiveQuery(async () => {
    const texts = await db.texts.bulkGet(textIds)
    return new Map(texts.flatMap((text) => (text ? [[text.id, text.title] as const] : [])))
  }, [textIds])
  const groups = useMemo(() => (saved && titles ? groupByText(saved, (id) => titles.get(id)) : undefined), [saved, titles])

  const byId = useMemo(() => new Map((saved ?? []).map((row) => [row.id, row])), [saved])
  /** The chosen sentences in the order chosen; one taken off the list leaves the choice too. */
  const chosenRows = useMemo(() => chosen.flatMap((id) => byId.get(id) ?? []), [chosen, byId])
  const positionOf = (id: string) => chosenRows.findIndex((row) => row.id === id) + 1

  const toggleChoice = (id: string) => setChosen((list) => (list.includes(id) ? list.filter((other) => other !== id) : [...list, id]))
  const chooseAll = (group: SentenceGroup) =>
    setChosen((list) => [...list, ...group.sentences.map((row) => row.id).filter((id) => !list.includes(id))])
  const move = (index: number, delta: -1 | 1) => setChosen(moveItem(chosenRows.map((row) => row.id), index, delta))
  const takeOut = (id: string) => {
    const next = chosenRows.map((row) => row.id).filter((other) => other !== id)
    setChosen(next)
    if (next.length === 0) setComposing(false)
  }

  const forget = (row: SavedSentenceRow) => {
    void forgetSavedSentence(row.id).then(() =>
      toast({ kind: 'success', title: t('favorites.removed'), action: { label: t('favorites.undo'), run: () => void keepSavedSentence(row) } }),
    )
  }

  const openEditor = () => navigate('/library/new', { state: { draft: composeDraft(chosenRows, app.uiLang) } })

  return (
    <>
      <PageHeader backTo="/library?fav=1" rubric={t('favorites.rubric')} title={t('favorites.sentencesTitle')} />

      {groups === undefined ? null : groups.length === 0 ? (
        <EmptyState
          title={t('favorites.emptyTitle')}
          body={t('favorites.emptyBody')}
          action={
            <ButtonLink to="/library" variant="secondary" icon="book-open-text">
              {t('favorites.toLibrary')}
            </ButtonLink>
          }
        />
      ) : (
        <>
          <p className="text-ink-soft">{t('favorites.intro')}</p>
          {groups.map((group, groupIndex) => {
            const exists = titles?.has(group.textId) ?? false
            const allChosen = group.sentences.every((row) => chosen.includes(row.id))
            return (
              <section key={group.textId} aria-labelledby={`saved-group-${groupIndex}`} className="mt-6">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <h2 id={`saved-group-${groupIndex}`} className="min-w-0 font-serif text-xl leading-tight font-semibold">
                    {exists ? (
                      <Link
                        to={`/library/${encodeURIComponent(group.textId)}`}
                        state={BACK_HERE}
                        className="inline-flex min-h-11 items-center gap-1 underline-offset-4 hover:underline"
                      >
                        {group.title}
                        <Icon name="caret-right" size={16} className="shrink-0 text-ink-faint" />
                      </Link>
                    ) : (
                      <>
                        {group.title} <span className="text-sm font-normal text-ink-faint">· {t('favorites.textGone')}</span>
                      </>
                    )}
                  </h2>
                  {group.sentences.length > 1 && !allChosen && (
                    <button
                      type="button"
                      onClick={() => chooseAll(group)}
                      className="min-h-11 shrink-0 text-sm font-semibold text-primary underline-offset-4 hover:underline"
                    >
                      {t('favorites.chooseAll')}
                    </button>
                  )}
                </div>
                <Card className="overflow-hidden p-0">
                  <ul className="divide-y divide-line">
                    {group.sentences.map((row) => {
                      const position = positionOf(row.id)
                      const picked = position > 0
                      return (
                        <li key={row.id} className={cn('flex items-start pr-2 transition-colors', picked && 'bg-gold-soft/35')}>
                          <button
                            type="button"
                            aria-pressed={picked}
                            onClick={() => toggleChoice(row.id)}
                            className="flex min-h-14 min-w-0 flex-1 items-start gap-3 py-3 pl-4 text-left"
                          >
                            <span
                              aria-hidden
                              className={cn(
                                'tabular mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border text-sm font-bold transition-colors',
                                picked ? 'border-gold-ink bg-gold-ink text-surface' : 'border-line-strong text-transparent',
                              )}
                            >
                              {picked ? position : ''}
                            </span>
                            <span className="min-w-0 flex-1 font-serif text-lg leading-snug text-ink">{row.content}</span>
                            {picked && <span className="sr-only">{t('favorites.chosenNumber', { n: position })}</span>}
                          </button>
                          <StarButton on toggle={false} onToggle={() => forget(row)} label={t('favorites.unsaveSentenceHint')} size={20} className="mt-1.5" />
                        </li>
                      )
                    })}
                  </ul>
                </Card>
              </section>
            )
          })}

          {chosenRows.length > 0 && (
            // Over the tab bar on phones, at the bottom of the window on wide screens; the list fades out under it.
            <div className="sticky bottom-[calc(max(env(safe-area-inset-bottom),0.5rem)+4.25rem)] z-10 -mx-5 mt-4 flex flex-wrap items-center justify-end gap-2 bg-gradient-to-t from-paper via-paper/90 to-transparent px-5 pt-6 pb-2 sm:-mx-8 sm:px-8 lg:bottom-0 lg:pb-6">
              <Button variant="secondary" onClick={() => setChosen([])}>
                {t('favorites.clearChoice')}
              </Button>
              <Button icon="note-pencil" onClick={() => setComposing(true)} aria-haspopup="dialog">
                {t('favorites.compose', { count: chosenRows.length })}
              </Button>
            </div>
          )}
        </>
      )}

      <Dialog
        open={composing && chosenRows.length > 0}
        onClose={() => setComposing(false)}
        title={t('favorites.composeTitle')}
        description={t('favorites.composeHint')}
        actions={
          <>
            <Button variant="ghost" onClick={() => setComposing(false)}>
              {t('common.cancel')}
            </Button>
            <Button icon="note-pencil" onClick={openEditor}>
              {t('favorites.openEditor')}
            </Button>
          </>
        }
      >
        <ol className="mt-4 divide-y divide-line rounded-2xl border border-line">
          {chosenRows.map((row, index) => (
            <li key={row.id} className="flex items-center gap-1 py-1 pr-1 pl-3">
              <span className="tabular w-5 shrink-0 text-right text-sm font-bold text-gold-ink">{index + 1}</span>
              <span className="min-w-0 flex-1 px-2 py-2 font-serif leading-snug text-ink">{row.content}</span>
              <span className="flex shrink-0 flex-col">
                <SmallButton icon="caret-up" label={t('favorites.moveUp')} disabled={index === 0} onClick={() => move(index, -1)} />
                <SmallButton
                  icon="caret-down"
                  label={t('favorites.moveDown')}
                  disabled={index === chosenRows.length - 1}
                  onClick={() => move(index, 1)}
                />
              </span>
              <SmallButton icon="x" label={t('favorites.takeOut')} onClick={() => takeOut(row.id)} />
            </li>
          ))}
        </ol>
      </Dialog>
    </>
  )
}
