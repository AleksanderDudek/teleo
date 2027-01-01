import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { Icon } from '@/components/icons/Icon'
import { IntentionPicker } from '@/components/intention/IntentionPicker'
import { IntentionView } from '@/components/intention/IntentionView'
import { ArchFrame } from '@/components/ui/ArchFrame'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { PageHeader } from '@/components/ui/PageHeader'
import { db } from '@/db/schema'
import { dayGrid, experimentStanding, journal } from '@/domain/experiment/rules'
import { novenaDayTitle, useToday } from '@/screens/Novenas/useNovenas'
import { deleteExperiment, startExperimentDay, setExperimentIntention, stopExperiment } from '@/services/experiments'
import { loadNovena } from '@/services/novenas'
import { protectionChanged } from '@/hooks/useProtection'
import { toast } from '@/stores/ui'
import { DayGrid } from './DayGrid'
import { DayNote } from './DayNote'
import { useExperiment } from './useExperiments'

/** One experiment (DECISIONS #188): the intention, the days, today's prayer and the journal. */
export default function Experiment() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { experimentId = '' } = useParams()
  const today = useToday()
  const row = useExperiment(experimentId)
  const textId = row?.prayer.kind === 'text' ? row.prayer.textId : undefined
  const prayerThere = useLiveQuery(async () => (textId ? !!(await db.texts.get(textId)) : true), [textId])
  const [starting, setStarting] = useState(false)
  const [asking, setAsking] = useState<'stop' | 'delete' | null>(null)
  const [choosing, setChoosing] = useState(false)
  const intentions = useLiveQuery(() => db.intentions.toArray(), [])

  if (row === undefined || prayerThere === undefined || intentions === undefined) return null
  if (row === null) {
    return (
      <>
        <PageHeader backTo="/experiments" title={t('experiment.notFound')} />
        <Link to="/experiments" className="font-semibold text-primary underline-offset-4 hover:underline">
          {t('experiment.backToList')}
        </Link>
      </>
    )
  }

  const standing = experimentStanding(row, today)
  const active = standing.state === 'active'
  const hasIntention = !!row.intentionId && intentions.some((item) => item.id === row.intentionId)
  const open = intentions.filter((item) => item.answeredAt === undefined)

  const pray = async () => {
    setStarting(true)
    try {
      const novena =
        row.prayer.kind === 'novena'
          ? { file: await loadNovena(row.lang, row.prayer.novenaId), titleOf: (day: number) => novenaDayTitle(t, row.title, day) }
          : undefined
      const run = await startExperimentDay(row.id, { fallbackPrompt: t('experiment.fallbackPrompt'), novena })
      navigate(`/play/${run.id}`)
    } catch {
      toast({ kind: 'error', title: t(row.prayer.kind === 'novena' ? 'experiment.loadError' : 'experiment.startError') })
      setStarting(false)
    }
  }

  return (
    <>
      <PageHeader backTo="/experiments" rubric={t('experiment.dayOf', { day: standing.day, total: row.days })} title={row.title} />

      <ArchFrame glow className="mt-6 px-5 pt-8 pb-6 text-center">
        <p className="rubric">{t('experiment.intention')}</p>
        {row.intention && <p className="mt-2 font-serif text-2xl font-semibold">{row.intention}</p>}
        <IntentionView intentionId={row.intentionId} brief className="mt-4" />
        <div className="mt-2 flex flex-wrap justify-center gap-x-2">
          {hasIntention ? (
            <ButtonLink variant="ghost" size="sm" to={`/dreams/${row.intentionId}`}>
              {t('experiment.openIntention')}
            </ButtonLink>
          ) : (
            <>
              <ButtonLink variant="ghost" size="sm" to={`/dreams/new?experiment=${row.id}`}>
                {row.intention ? t('experiment.editIntention') : t('experiment.addIntention')}
              </ButtonLink>
              {open.length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => setChoosing(true)}>
                  {t('experiment.fromGallery')}
                </Button>
              )}
            </>
          )}
        </div>

        <DayGrid marks={dayGrid(row, today)} className="mt-5" />
        <p className="mt-3 text-sm text-ink-soft">
          {t('experiment.progress', { done: standing.prayed, total: row.days })}
          {standing.missed > 0 && ` · ${t('experiment.missed', { count: standing.missed })}`}
        </p>
        {standing.state === 'finished' && <p className="mt-3 font-semibold text-ok">{t('experiment.finished', { done: standing.prayed, total: row.days })}</p>}
        {standing.state === 'stopped' && <p className="mt-3 font-semibold text-ink-soft">{t('experiment.stopped', { done: standing.prayed })}</p>}
        {active && standing.prayedToday && (
          <p className="mt-3 flex items-center justify-center gap-1.5 font-semibold text-ok">
            <Icon name="check-circle" size={18} />
            {t('experiment.doneToday')}
          </p>
        )}
        {!prayerThere && <p className="mt-4 rounded-2xl bg-sunk px-4 py-3 text-sm text-ink-soft">{t('experiment.prayerGone')}</p>}
        {active && prayerThere && (
          <Button
            size="hero"
            block
            icon="play"
            iconFill
            variant={standing.prayedToday ? 'secondary' : 'primary'}
            className="mt-5"
            disabled={starting}
            onClick={() => void pray()}
          >
            {standing.prayedToday ? t('experiment.prayAgain') : t('experiment.prayToday')}
          </Button>
        )}
      </ArchFrame>

      <section className="mt-8" aria-labelledby="experiment-journal">
        <h2 id="experiment-journal" className="text-2xl font-semibold">
          {t('experiment.journal')}
        </h2>
        <p className="mt-1 mb-4 text-sm text-ink-soft">{t('experiment.journalHint')}</p>
        <ol className="space-y-4">
          {journal(row, today).map((entry) => (
            <li key={entry.day} className="card p-4">
              <p className="mb-2 flex items-center gap-2 font-semibold">
                {entry.prayed && <Icon name="check-circle" size={18} className="text-ok" />}
                {t('experiment.dayNumber', { day: entry.number })}
                {/* Today is not missed yet. */}
                {(entry.prayed || entry.day !== today || !active) && (
                  <span className="text-sm font-normal text-ink-soft">· {entry.prayed ? t('experiment.dayPrayed') : t('experiment.dayMissed')}</span>
                )}
              </p>
              <DayNote key={entry.day} experimentId={row.id} day={entry.day} number={entry.number} initial={entry.note} />
            </li>
          ))}
        </ol>
      </section>

      <details className="card mt-8 px-4">
        <summary className="flex min-h-12 cursor-pointer items-center font-semibold text-primary">{t('experiment.more')}</summary>
        <div className="flex flex-col items-start gap-2 pb-4">
          {active && (
            <Button variant="ghost" onClick={() => setAsking('stop')}>
              {t('experiment.stop')}
            </Button>
          )}
          <Button variant="ghost" onClick={() => setAsking('delete')}>
            {t('experiment.delete')}
          </Button>
        </div>
      </details>

      <IntentionPicker
        open={choosing}
        intentions={open}
        onClose={() => setChoosing(false)}
        onPick={async (picked) => {
          setChoosing(false)
          await setExperimentIntention(row.id, picked.id)
          protectionChanged()
        }}
      />
      <Dialog
        open={asking !== null}
        onClose={() => setAsking(null)}
        title={t(asking === 'delete' ? 'experiment.deleteTitle' : 'experiment.stopTitle')}
        description={t(asking === 'delete' ? 'experiment.deleteBody' : 'experiment.stopBody')}
        actions={
          <>
            <Button variant="ghost" onClick={() => setAsking(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              onClick={async () => {
                if (asking === 'delete') {
                  await deleteExperiment(row.id)
                  navigate('/experiments', { replace: true })
                } else {
                  await stopExperiment(row.id)
                }
                protectionChanged()
                setAsking(null)
              }}
            >
              {t(asking === 'delete' ? 'experiment.delete' : 'experiment.stop')}
            </Button>
          </>
        }
      />
    </>
  )
}
