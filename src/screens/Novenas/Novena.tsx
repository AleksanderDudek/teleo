import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { Icon } from '@/components/icons/Icon'
import { SentenceText } from '@/components/speech/SentenceText'
import { ArchFrame } from '@/components/ui/ArchFrame'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { PageHeader } from '@/components/ui/PageHeader'
import { ProgressRing } from '@/components/ui/Progress'
import { nextStart } from '@/domain/novena/calendar'
import { daySentences, novenaStanding, textIndexOf } from '@/domain/novena/progress'
import { WORDS_PER_MINUTE } from '@/domain/reading/pace'
import { countWords } from '@/domain/text/countWords'
import { isOwnWords } from '@/domain/text/ownWords'
import type { DayKey } from '@/domain/types'
import { setNovenaAside, startNovenaDay } from '@/services/novenas'
import { useAppSettings } from '@/stores/settings'
import { toast } from '@/stores/ui'
import { novenaDayTitle, useNovenaFile, useNovenaIndex, useNovenaRows, useToday } from './useNovenas'

/** One novena (DECISIONS #182): where it stands, the day that is due and its words. */
export default function Novena() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { novenaId = '' } = useParams()
  const { uiLang, grammaticalForm } = useAppSettings()
  const today = useToday()
  const { data: entries, error: indexError } = useNovenaIndex(uiLang)
  const entry = entries?.find(({ id }) => id === novenaId)
  const { data: file, error: fileError } = useNovenaFile(uiLang, entry?.id)
  const rows = useNovenaRows()
  const [starting, setStarting] = useState(false)
  const [asking, setAsking] = useState(false)

  if (entries && !entry) {
    return (
      <>
        <PageHeader backTo="/novenas" title={t('novena.notFound')} />
        <Link to="/novenas" className="font-semibold text-primary underline-offset-4 hover:underline">
          {t('novena.backToList')}
        </Link>
      </>
    )
  }
  if (indexError || fileError) {
    return (
      <>
        <PageHeader backTo="/novenas" title={entry?.title ?? t('novena.title')} />
        <p className="rounded-2xl bg-bad-soft px-4 py-3 text-bad">{t('novena.loadError')}</p>
      </>
    )
  }
  if (!entry || !file || !rows) return null

  const row = rows.find((item) => item.novenaId === entry.id)
  const standing = novenaStanding(row, entry.days, today)
  const theme = file.texts[textIndexOf(file, standing.day)]?.theme
  const sentences = daySentences(file, standing.day, grammaticalForm)
  const moments = sentences.filter(isOwnWords).length
  const minutes = Math.max(1, Math.round(countWords(sentences.filter((sentence) => !isOwnWords(sentence)).join(' ')) / WORDS_PER_MINUTE[uiLang]))
  // Day keys are calendar labels: shown as they are, whatever the time zone.
  const date = (key: DayKey) => new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${key}T00:00:00Z`))
  const facts = [
    entry.start && t('novena.usualStart', { date: date(nextStart(entry.start, today)) }),
    entry.feast && t('novena.feast', { date: date(`2024-${entry.feast}`) }),
    entry.patron && t('novena.patron', { list: entry.patron }),
  ].filter((fact): fact is string => !!fact)

  const pray = async () => {
    setStarting(true)
    try {
      const run = await startNovenaDay(file, (day) => novenaDayTitle(t, entry.title, day))
      navigate(`/play/${run.id}`)
    } catch {
      toast({ kind: 'error', title: t('novena.startError') })
      setStarting(false)
    }
  }

  return (
    <>
      <PageHeader backTo="/novenas" rubric={t('novena.lengthRubric', { count: entry.days })} title={entry.title} />

      <ArchFrame glow className="mt-6 px-5 pt-8 pb-6 text-center">
        <div className="flex justify-center">
          <ProgressRing value={standing.done} max={entry.days} size={148} label={t('novena.progress', { done: standing.done, total: entry.days })}>
            <div>
              <span className="block text-xs font-semibold text-ink-soft">{t('novena.day')}</span>
              <span className="tabular block text-4xl leading-tight font-semibold">{standing.day}</span>
              <span className="block text-xs font-semibold text-ink-soft">{t('novena.ofDays', { total: entry.days })}</span>
            </div>
          </ProgressRing>
        </div>
        {theme && <p className="mt-4 font-serif text-2xl font-semibold">{theme}</p>}
        <p className="mt-2 text-sm text-ink-soft">
          {moments > 0 ? t('novena.minutesAndOwn', { minutes }) : t('novena.minutes', { minutes })}
        </p>
        {standing.today && (
          <p className="mt-3 flex items-center justify-center gap-1.5 font-semibold text-ok">
            <Icon name="check-circle" size={18} />
            {standing.finished ? t('novena.finished') : t('novena.doneToday')}
          </p>
        )}
        {standing.missed > 0 && <p className="mx-auto mt-3 max-w-sm text-sm text-ink-soft">{t('novena.missed')}</p>}
        <Button size="hero" block icon="play" iconFill className="mt-5" disabled={starting} onClick={() => void pray()}>
          {standing.today ? t('novena.prayAgain') : standing.done === 0 ? t('novena.begin') : t('novena.pray', { day: standing.day })}
        </Button>
      </ArchFrame>

      {facts.length > 0 && (
        <ul className="mt-6 space-y-2 text-ink">
          {facts.map((fact) => (
            <li key={fact} className="flex items-start gap-2.5">
              <Icon name="sparkle" size={18} className="mt-1 shrink-0 text-gold-ink" />
              <span className="min-w-0">{fact}</span>
            </li>
          ))}
        </ul>
      )}
      {!!row && row.rounds > 0 && <p className="mt-4 text-sm font-semibold text-ok">{t('novena.rounds', { count: row.rounds })}</p>}

      {/* The same novena as a prayer experiment: a fixed period, an intention and a note a day (DECISIONS #188). */}
      <div className="mt-4 text-center">
        <ButtonLink to={`/experiments/new?novena=${encodeURIComponent(entry.id)}`} variant="ghost" icon="hourglass">
          {t('experiment.withNovena')}
        </ButtonLink>
      </div>

      <details className="card mt-6 px-4">
        <summary className="flex min-h-12 cursor-pointer items-center font-semibold text-primary">{t('novena.words', { day: standing.day })}</summary>
        <ol className="space-y-1.5 pb-4 font-serif text-lg leading-snug text-ink">
          {sentences.map((sentence, index) => (
            <li key={index}>
              <SentenceText content={sentence} />
            </li>
          ))}
        </ol>
      </details>

      {standing.done > 0 && !standing.finished && (
        <div className="mt-6 text-center">
          <Button variant="ghost" onClick={() => setAsking(true)}>
            {t('novena.setAside')}
          </Button>
        </div>
      )}
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        title={t('novena.setAsideTitle')}
        description={t('novena.setAsideBody')}
        actions={
          <>
            <Button variant="ghost" onClick={() => setAsking(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              onClick={async () => {
                await setNovenaAside(entry.id)
                setAsking(false)
              }}
            >
              {t('novena.setAside')}
            </Button>
          </>
        }
      />
    </>
  )
}
