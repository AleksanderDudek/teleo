import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { ActionTile, ActionTileLink, ActionTiles } from '@/components/ui/ActionTile'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { chipClass } from '@/components/ui/chipClasses'
import { Dialog } from '@/components/ui/Dialog'
import { StarButton } from '@/components/favorites/StarButton'
import { IconHalo } from '@/components/ui/IconHalo'
import { PageHeader } from '@/components/ui/PageHeader'
import { MemoryStartDialog } from '@/components/MemoryStartDialog'
import { PrayerShareDialog } from '@/components/share/PrayerShare'
import { isShareable } from '@/components/share/shareHelpers'
import { Icon } from '@/components/icons/Icon'
import { SentenceText } from '@/components/speech/SentenceText'
import { TextTypeIcon } from '@/components/TextTypeIcon'
import { savedFor } from '@/domain/favorites/sentences'
import type { MemoryLevel } from '@/domain/memory/mask'
import { libraryBackTo } from '@/domain/text/libraryFilter'
import { needsOf } from '@/domain/text/needs'
import { useIsFavorite, useSavedOfText } from '@/hooks/useFavorites'
import { useText } from '@/hooks/useText'
import { cn } from '@/lib/cn'
import { toggleFavorite, toggleSavedSentence } from '@/services/favorites'
import { startRun } from '@/services/sessions'
import { copyTextAsOwn, deleteUserText, setTextArchived } from '@/services/texts'
import { toast, useUiStore } from '@/stores/ui'
import { Recitations } from './Recitations'
import { RelatedTexts } from './RelatedTexts'
import { SetStrip } from './SetStrip'
import { TextAchievements } from './TextAchievements'

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl bg-sunk px-4 py-3">
      <dt className="text-xs font-semibold tracking-wide text-ink-soft uppercase">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold text-ink">{value}</dd>
    </div>
  )
}

export default function TextDetail() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const backTo = libraryBackTo(location.state)
  const { textId } = useParams()
  const view = useText(textId)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [starting, setStarting] = useState(false)
  const [choosingMemory, setChoosingMemory] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [sharing, setSharing] = useState(false)
  const favorite = useIsFavorite(textId)
  const saved = useSavedOfText(textId)
  // One toast about favourites at a time: starring sentence after sentence must not pile them up.
  const lastToast = useRef<string | null>(null)

  if (view === undefined) return null
  if (view === null) {
    return (
      <>
        <PageHeader backTo={backTo} title={t('textDetail.notFound')} />
        <ButtonLink to={backTo} variant="secondary">
          {t('common.back')}
        </ButtonLink>
      </>
    )
  }

  const { text, segments, stats } = view
  const encodedId = encodeURIComponent(text.id)
  const needs = needsOf(text)
  const lastPracticed = stats?.lastPracticedAt
    ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(stats.lastPracticedAt)
    : t('textDetail.never')

  const dismissLast = () => {
    if (lastToast.current) useUiStore.getState().dismissToast(lastToast.current)
  }
  /** A star given says so, with the way to its list; a star taken away only clears that word (DECISIONS #154). */
  const announce = (given: boolean, title: string, link: { label: string; to: string }) => {
    dismissLast()
    lastToast.current = given ? toast({ kind: 'success', title, action: { label: link.label, run: () => navigate(link.to) } }) : null
  }
  const toggleStar = async () =>
    announce(await toggleFavorite(text.id), t('favorites.starred'), { label: t('favorites.seeFavorites'), to: '/library?fav=1' })
  const toggleSentence = async (segmentId: string) =>
    announce(await toggleSavedSentence(text.id, segmentId), t('favorites.sentenceSaved'), {
      label: t('favorites.seeSentences'),
      to: '/library/sentences',
    })

  const star = (
    <StarButton
      on={favorite === true}
      onToggle={() => void toggleStar()}
      label={t('favorites.star')}
      hint={favorite ? t('favorites.unstarHint') : t('favorites.starHint')}
    />
  )

  const sayNow = async (memoryLevel?: MemoryLevel) => {
    setStarting(true)
    try {
      const run = await startRun({ kind: 'text', textId: text.id, memoryLevel })
      navigate(`/play/${run.id}`)
    } finally {
      setStarting(false)
    }
  }

  return (
    <>
      <PageHeader
        backTo={backTo}
        rubric={t(`textTypes.${text.type}`)}
        title={text.title}
        subtitle={
          <span className="inline-flex items-center gap-2 text-sm">
            <TextTypeIcon type={text.type} size={16} className="text-gold-ink" />
            {t('counts.segments', { count: segments.length })} · {text.source === 'builtin' ? t('library.builtin') : t('library.own')}
          </span>
        }
        actions={star}
        barAction={
          <div className="flex">
            {star}
            {isShareable(text) && (
              <button
                type="button"
                onClick={() => setSharing(true)}
                aria-label={t('sharePrayer.barLabel')}
                title={t('sharePrayer.barLabel')}
                className="grid size-11 place-items-center rounded-full text-ink transition-colors hover:bg-sunk active:bg-sunk"
              >
                <Icon name="share-network" size={22} />
              </button>
            )}
          </div>
        }
      />

      {/* One loud action, full width; the others alike in one row under it (DECISIONS #161). */}
      <div className="space-y-2">
        <Button data-tour="say" size="lg" block onClick={() => void sayNow()} disabled={starting || segments.length === 0} icon="mic-halo">
          {t('textDetail.sayNow')}
        </Button>
        <ActionTiles count={isShareable(text) ? 4 : 3}>
          <ActionTile
            data-tour="memory"
            icon="brain"
            label={t('memory.button')}
            onClick={() => setChoosingMemory(true)}
            disabled={starting || segments.length === 0}
          />
          <ActionTileLink data-tour="task" to={`/tasks/new?text=${encodedId}`} icon="list-checks" label={t('textDetail.taskTile')} />
          {isShareable(text) && (
            <ActionTile icon="share-network" label={t('sharePrayer.button')} onClick={() => setSharing(true)} aria-haspopup="dialog" />
          )}
          {/* Copy/edit, hide and delete are kept apart from the practice buttons (DECISIONS #128). */}
          <ActionTile icon="dots-three" label={t('common.more')} onClick={() => setMoreOpen(true)} aria-haspopup="dialog" />
        </ActionTiles>
        {/* A prayer experiment with this prayer (DECISIONS #188): a fifth tile would not fit a phone. */}
        <ButtonLink to={`/experiments/new?text=${encodedId}`} variant="ghost" icon="hourglass" block className="mt-1">
          {t('experiment.withPrayer')}
        </ButtonLink>
      </div>

      <SetStrip text={text} backTo={backTo} />

      {text.archived && <p className="mt-4 rounded-xl bg-sunk px-4 py-3 text-sm text-ink-soft">{t('textDetail.hiddenNote')}</p>}

      {text.note && (
        <section aria-labelledby="note-heading" className="mt-6 rounded-2xl bg-sunk px-5 py-4">
          <h2 id="note-heading" className="mb-2 text-xs font-semibold tracking-wide text-ink-soft uppercase">
            {t('textDetail.noteHeading')}
          </h2>
          {text.note.split('\n\n').map((paragraph, index) => (
            <p key={index} className="mt-2 text-sm leading-relaxed text-ink first-of-type:mt-0">
              {paragraph}
            </p>
          ))}
        </section>
      )}

      {/* The text itself first; statistics and achievements below, folded (DECISIONS #128). */}
      <section aria-labelledby="segments-heading" className="mt-8">
        <h2 id="segments-heading" className="text-2xl font-semibold">
          {t('textDetail.segmentsHeading')}
        </h2>
        {/* Sentences starred here are the stuff an own prayer is put together from (DECISIONS #154). */}
        <p className="mt-1 mb-3 flex flex-wrap items-center gap-x-2 text-sm text-ink-soft">
          <span>{t('favorites.sentenceHint')}</span>
          {saved && saved.length > 0 && (
            <Link to="/library/sentences" className="inline-flex min-h-11 items-center gap-1 font-semibold text-gold-ink underline-offset-4 hover:underline">
              {t('favorites.savedHere', { count: saved.length })}
              <Icon name="caret-right" size={14} />
            </Link>
          )}
        </p>
        <Card className="overflow-hidden p-0">
          <ol className="divide-y divide-line">
            {segments.map((segment, index) => {
              const on = saved !== undefined && savedFor(saved, text.id, segment) !== undefined
              return (
                <li key={segment.id} className={cn('flex items-start gap-3 py-2 pr-2 pl-5 transition-colors', on && 'bg-gold-soft/35')}>
                  <span className="tabular mt-3 min-w-5 shrink-0 text-right text-sm font-bold text-gold-ink">{index + 1}</span>
                  <p className="min-w-0 flex-1 py-2 font-serif text-lg leading-snug text-ink"><SentenceText content={segment.content} /></p>
                  <StarButton
                    on={on}
                    onToggle={() => void toggleSentence(segment.id)}
                    label={t('favorites.sentenceStar', { n: index + 1 })}
                    hint={on ? t('favorites.unsaveSentenceHint') : t('favorites.saveSentenceHint')}
                    size={20}
                  />
                </li>
              )
            })}
          </ol>
        </Card>
      </section>

      <Recitations text={text} />

      {/* About this text first — its progress and history — then what it is prayed for, and the way on to others last
          (DECISIONS #161: proximity; the end of the page is the next step). */}
      <details className="group mt-6 rounded-3xl border border-line bg-surface">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-5 py-3 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="block font-serif text-xl font-semibold">{t('textDetail.progressHeading')}</span>
            <span className="block text-sm text-ink-soft">
              {t('textDetail.progressSummary', { count: stats?.repetitions ?? 0, last: lastPracticed })}
            </span>
          </span>
          <Icon name="caret-down" size={20} className="text-ink-soft transition-transform group-open:rotate-180" />
        </summary>
        <div className="px-5 pb-5">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label={t('textDetail.statRepetitions')} value={stats?.repetitions ?? 0} />
            <Stat label={t('textDetail.statSegments')} value={stats?.segmentsAccepted ?? 0} />
            <Stat label={t('textDetail.statStreak')} value={stats?.currentDayStreak ?? 0} />
            <Stat label={t('textDetail.statBestStreak')} value={stats?.bestDayStreak ?? 0} />
            <Stat label={t('textDetail.statPerfect')} value={stats?.perfectRuns ?? 0} />
            <Stat label={t('textDetail.statLast')} value={lastPracticed} />
          </dl>
          <TextAchievements text={text} stats={stats} segmentCount={segments.length} />
        </div>
      </details>

      <Link to={`/progress/history?text=${encodedId}`} className="card card-lift mt-3 flex items-center gap-4 p-4">
        <IconHalo icon="clock-counter-clockwise" tone="sunk" size={40} iconSize={20} />
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-lg font-semibold">{t('textDetail.historyLink')}</span>
          <span className="block text-sm text-ink-soft">{t('textDetail.historyHint')}</span>
        </span>
        <Icon name="caret-right" size={20} className="shrink-0 text-ink-faint" />
      </Link>

      {needs.length > 0 && (
        <section aria-labelledby="needs-heading" className="mt-8">
          <h2 id="needs-heading" className="mb-2 text-xs font-semibold tracking-wide text-ink-soft uppercase">
            {t('textDetail.needsHeading')}
          </h2>
          <ul className="flex flex-wrap gap-2">
            {needs.map((need) => (
              <li key={need}>
                <Link to={`/library?need=${need}`} className={chipClass(false)}>
                  {t(`needs.items.${need}`)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {text.tags.length > 0 && <p className="mt-3 text-sm text-ink-soft">{t('textDetail.tags', { tags: text.tags.join(' · ') })}</p>}
      {text.source === 'builtin' && <p className="mt-3 text-sm text-ink-soft">{t('textDetail.builtinNote')}</p>}

      <RelatedTexts text={text} backTo={backTo} />

      <Dialog open={moreOpen} onClose={() => setMoreOpen(false)} title={text.title}>
        <div className="mt-4 flex flex-col gap-2">
          {text.source === 'user' ? (
            <ButtonLink to={`/library/${encodedId}/edit`} variant="secondary" icon="pencil-simple" block>
              {t('common.edit')}
            </ButtonLink>
          ) : (
            <Button
              variant="secondary"
              icon="copy"
              block
              onClick={async () => {
                const copy = await copyTextAsOwn(text.id, t('textDetail.copyTitle', { title: text.title }))
                toast({ kind: 'success', title: t('textDetail.copied') })
                navigate(`/library/${encodeURIComponent(copy.id)}/edit`)
              }}
            >
              {t('textDetail.copy')}
            </Button>
          )}
          <Button
            variant="secondary"
            block
            icon={text.archived ? 'eye' : 'eye-slash'}
            onClick={() => {
              const hide = !text.archived
              setMoreOpen(false)
              void setTextArchived(text.id, hide).then(() =>
                toast({
                  kind: 'success',
                  title: hide ? t('textDetail.hiddenToast') : t('textDetail.shownToast'),
                  action: { label: t('textDetail.undo'), run: () => void setTextArchived(text.id, !hide) },
                }),
              )
            }}
          >
            {text.archived ? t('textDetail.unhide') : t('textDetail.hide')}
          </Button>
          {text.source === 'user' && (
            <Button
              variant="ghost"
              block
              icon="trash"
              onClick={() => {
                setMoreOpen(false)
                setConfirmDelete(true)
              }}
            >
              {t('textDetail.delete')}
            </Button>
          )}
        </div>
      </Dialog>

      {isShareable(text) && <PrayerShareDialog textId={text.id} open={sharing} onClose={() => setSharing(false)} />}
      <MemoryStartDialog
        open={choosingMemory}
        onClose={() => setChoosingMemory(false)}
        onStart={(level) => {
          setChoosingMemory(false)
          void sayNow(level)
        }}
      />
      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={t('textDetail.deleteTitle', { title: text.title })}
        description={t('textDetail.deleteBody')}
        actions={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await deleteUserText(text.id)
                setConfirmDelete(false)
                toast({ kind: 'success', title: t('textDetail.deleted') })
                navigate(backTo, { replace: true })
              }}
            >
              {t('common.delete')}
            </Button>
          </>
        }
      />
    </>
  )
}
