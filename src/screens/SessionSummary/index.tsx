import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { AchievementBadge } from '@/components/AchievementBadge'
import { Guardian } from '@/components/brand/Guardian'
import { NextMilestone } from '@/components/progress/NextMilestone'
import { StatTile } from '@/components/progress/StatTile'
import { PrayerShareButton } from '@/components/share/PrayerShare'
import { isShareable } from '@/components/share/shareHelpers'
import { ShareSessionButton } from '@/components/share/ShareSessionButton'
import { formatShare } from '@/components/share/shareText'
import { SupportBanner } from '@/components/support/SupportBanner'
import { SupportStrip } from '@/components/support/SupportStrip'
import { ArchFrame } from '@/components/ui/ArchFrame'
import { cn } from '@/lib/cn'
import { Icon } from '@/components/icons/Icon'
import { InstallOffer } from '@/components/install/InstallSheet'
import { Button, ButtonLink } from '@/components/ui/Button'
import { buttonClasses } from '@/components/ui/buttonClasses'
import { ProgressRing } from '@/components/ui/Progress'
import { RecitationReview, ReviewNeedsTranscripts } from '@/components/review/RecitationReview'
import { db } from '@/db/schema'
import { collapseMilestones, computeStreak, dayMarksFrom, levelInfo } from '@/domain/gamification'
import { experimentStanding } from '@/domain/experiment/rules'
import { summarizeRun } from '@/domain/session'
import { dayKeyFor } from '@/domain/time/dayKey'
import { achievementDescription, achievementName, achievementQuip, levelName } from '@/i18n/dynamic'
import { startRun, type StartRunInput } from '@/services/sessions'
import { taskViews } from '@/services/tasks'
import { useAppSettings, useGameState } from '@/stores/settings'
import { isDeuterocanonical } from '@/domain/bible/books'
import { startNextReading, useBibleShare } from '@/screens/Bible/useBible'
import { useNextLesson } from '@/screens/Course/useCourse'
import { DayNote } from '@/screens/Experiments/DayNote'
import { toast, useUiStore } from '@/stores/ui'

const JUST_ENDED_MS = 10 * 60_000

export default function SessionSummary() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { runId } = useParams()
  const app = useAppSettings()
  const game = useGameState()
  const clearToasts = useUiStore((s) => s.clearToasts)
  const bibleShare = useBibleShare()
  const [startingNext, setStartingNext] = useState(false)
  // Celebration toasts from the last sentence would cover this screen, which lists them anyway.
  useEffect(() => clearToasts(), [clearToasts])
  const data = useLiveQuery(async () => {
    const run = runId ? await db.sessionRuns.get(runId) : undefined
    if (!run) return null
    const now = Date.now()
    const until = run.endedAt ?? now
    const [daily, achievements, texts] = await Promise.all([
      db.dailyStats.toArray(),
      run.unlocked
        ? db.achievements.bulkGet(run.unlocked).then((rows) => rows.filter((row) => row !== undefined))
        : db.achievements.where('unlockedAt').between(run.startedAt, until, true, true).toArray(),
      db.texts.toArray(),
    ])
    const said = run.textId ? texts.find((x) => x.id === run.textId) : undefined
    const bible = said?.bible
    // A part said on its own leads on to the next part of its prayer (DECISIONS #144).
    const set = said?.set
    const nextPart = set && texts.find((x) => x.lang === said.lang && x.set?.key === set.key && x.set.part === set.part + 1 && !x.archived)
    // A lesson's prayer leads on to the next lesson's reading (DECISIONS #163).
    const course = said?.course
    const lessonDone = said && course ? (await db.courseLessons.get(`${said.lang}.${course.lesson}`)) !== undefined : false
    // A day of a novena leads back to it (DECISIONS #182).
    const novena = said?.novena
    // A day of a prayer experiment leads back to it, and asks for today's note (DECISIONS #188).
    const experiment = run.experimentId ? await db.experiments.get(run.experimentId) : undefined
    // The daily tasks this run advanced, with where they stand now.
    const advanced = new Set((await db.taskLog.where('runId').equals(run.id).toArray()).map((row) => row.taskId))
    const tasks = advanced.size > 0 ? (await taskViews(now)).filter((view) => advanced.has(view.task.id)) : []
    // Right after the session, not when opened from the history: the moment for the install offer (DECISIONS #140).
    const justEnded = run.endedAt !== undefined && now - run.endedAt < JUST_ENDED_MS
    // The prayer review: each text said in full, as it was heard (DECISIONS #148).
    const recitations = await db.recitations.where('sessionRunId').equals(run.id).sortBy('endedAt')
    return {
      run,
      recitations,
      daily,
      achievements,
      bible,
      set,
      nextPart,
      course,
      novena,
      experiment,
      courseLang: said?.lang,
      lessonDone,
      // A session of one prayer: that prayer can be passed on from here (DECISIONS #149).
      shareable: said && isShareable(said) ? said.id : undefined,
      tasks,
      justEnded,
      today: dayKeyFor(now, app.dayStartHour),
      titles: new Map(texts.map((x) => [x.id, x.title])),
    }
  }, [runId, app.dayStartHour])
  const nextLesson = useNextLesson(data?.courseLang ?? app.uiLang, data?.course !== undefined)

  if (data === undefined) return null
  if (data === null) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-6 text-center">
        <p className="text-xl">{t('player.notFound')}</p>
        <ButtonLink to="/">{t('errors.home')}</ButtonLink>
      </main>
    )
  }

  const { run, daily, achievements, titles, today, bible, set, nextPart, course, novena, experiment, lessonDone, shareable, tasks, justEnded, recitations } = data
  // Reviews are what was said: without transcripts there are none to show, and the summary says how to get them.
  const reviewsOff = !app.saveTranscripts && !bible && run.plan.some((entry) => entry.fullText)
  const summary = summarizeRun(run.plan, run.entries)
  const todayStats = daily.find((d) => d.dayKey === today)
  const goalLeft = Math.max(0, app.dailyGoal - (todayStats?.segmentsAccepted ?? 0))
  const streak = computeStreak(dayMarksFrom(daily), today).current
  // A run of sentence milestones reads as the highest one (DECISIONS #165).
  const unlockedNow = collapseMilestones(achievements)
  const sentencesSaid = daily.reduce((sum, day) => sum + day.segmentsAccepted, 0)
  const clean = summary.skipped === 0 && summary.accepted > 0
  // Opened from the history later: the level banner and the tasks' standing are about now, not that run.
  const sameDay = run.dayKey === today
  const levelBefore = levelInfo(game.totalXp - run.xpEarned).level
  const levelNow = levelInfo(game.totalXp).level
  // Only while the experiment runs is today one of its days.
  const experimentDay = experiment && experimentStanding(experiment, today).state === 'active' ? experimentStanding(experiment, today) : null
  const again: StartRunInput | null = run.taskId
    ? { kind: 'task', taskId: run.taskId }
    : run.templateId
      ? { kind: 'template', templateId: run.templateId }
      : run.textId
        ? { kind: 'text', textId: run.textId }
        : null

  return (
    <>
    <SupportStrip />
    <main id="main" className="mx-auto flex min-h-dvh max-w-xl flex-col px-5 pt-6 text-center sm:px-6">
      {/* The hero window: the Guardian in a stained-glass arch. */}
      <ArchFrame glow className="px-5 py-7">
        <Guardian mood={clean ? 'celebrate' : 'encourage'} size={170} decorative className="mx-auto animate-rise" />
        <p className="rubric mt-2">
          <Link to="/progress/history" className="underline-offset-4 hover:underline">
            {run.title}
          </Link>
        </p>
        <h1 className="mt-1 text-4xl font-semibold">{clean ? t('summary.title') : t('summary.titleIncomplete')}</h1>
        {set && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-gold-ink">
            <Icon name="stack" size={16} />
            {t('summary.partDone', { part: set.part, parts: set.parts, set: set.title })}
          </p>
        )}
        {course && lessonDone && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-gold-ink">
            <Icon name="book-open-text" size={16} />
            {t('summary.lessonDone', { number: course.number, total: course.of })}
          </p>
        )}
        {novena && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-gold-ink">
            <Icon name="church" size={16} />
            {t('summary.novenaDay', { day: novena.day, total: novena.of })}
          </p>
        )}
        {experimentDay && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-gold-ink">
            <Icon name="hourglass" size={16} />
            {t('experiment.summaryDay', { day: experimentDay.day, total: experiment!.days })}
          </p>
        )}
        {summary.skipped > 0 && <p className="mt-2 text-ink-soft">{t('summary.skipped', { count: summary.skipped })}</p>}
        {sameDay && levelNow > levelBefore && (
          <p className="mx-auto mt-4 inline-flex rounded-full bg-gold-soft px-4 py-1.5 font-semibold text-gold-ink shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--gold)_45%,transparent)] animate-rise">
            {t('level.up', { name: levelName(t, levelNow) })}
          </p>
        )}

        {bible && !isDeuterocanonical(bible.book) && bibleShare !== undefined && (
          <p className="mt-3 font-semibold text-primary">{t('summary.biblePercent', { percent: formatShare(bibleShare, i18n.language) })}</p>
        )}

        <div className="mt-7 flex justify-center">
          <ProgressRing value={todayStats?.segmentsAccepted ?? 0} max={app.dailyGoal} label={t('summary.goal')} size={148}>
            <span className="block text-xs font-semibold tracking-wide text-ink-soft uppercase">{t('summary.goal')}</span>
            <span className="block text-2xl font-semibold">
              {t('summary.goalValue', { done: todayStats?.segmentsAccepted ?? 0, goal: app.dailyGoal })}
            </span>
          </ProgressRing>
        </div>
        {/* What is left says where to go next; reached, it closes the day on a high note (DECISIONS #161). */}
        {sameDay && (
          <p className={cn('mt-3 text-sm font-semibold', goalLeft === 0 ? 'text-ok' : 'text-ink-soft')}>
            {goalLeft === 0 ? t('summary.goalReached') : t('summary.goalLeft', { count: goalLeft })}
          </p>
        )}
      </ArchFrame>

      {/* The day's note, while the prayer is fresh (DECISIONS #188). */}
      {experiment && experimentDay && sameDay && (
        <section className="card mt-6 p-4 text-left">
          <DayNote key={today} experimentId={experiment.id} day={today} number={experimentDay.day} initial={experiment.notes[today] ?? ''} label={t('experiment.noteToday')} />
        </section>
      )}

      <dl className="mt-6 grid grid-cols-2 gap-3">
        <StatTile sunk label={t('summary.accepted')} value={`${summary.accepted}/${summary.total}`} />
        <StatTile sunk label={t('summary.texts')} value={String(summary.textsCompleted)} />
        <StatTile sunk label={t('summary.firstTry')} value={`${Math.round(summary.firstTryRate * 100)}%`} />
        <StatTile sunk label={t('summary.xp')} value={`+${run.xpEarned}`} />
        <StatTile sunk label={t('summary.streak')} value={String(streak)} />
      </dl>
      {sameDay && <NextMilestone sentences={sentencesSaid} className="mt-3" />}

      {sameDay && tasks.length > 0 && (
        <ul className="mt-4 space-y-2 text-left">
          {tasks.map((view) => (
            <li key={view.task.id} className="card flex items-center gap-3 p-3">
              <Icon name="list-checks" size={22} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-serif text-lg font-semibold">{view.text?.title ?? t('tasks.missingText')}</span>
                <span className="block text-sm text-ink-soft">{t('summary.task', { done: view.progress.doneToday, of: view.task.timesPerDay, day: view.progress.dayIndex, days: view.progress.days })}</span>
              </span>
              <Link to="/tasks" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
                {t('summary.taskLink')}
              </Link>
            </li>
          ))}
        </ul>
      )}

      {/* The peak of the session — what it unlocked — right after its numbers, before the details (DECISIONS #161). */}
      {achievements.length > 0 && (
        <section aria-labelledby="new-achievements-title" className="mt-8 text-left">
          <h2 id="new-achievements-title" className="mb-3 text-2xl font-semibold">
            {t('summary.newAchievements')}
          </h2>
          <ul className="space-y-2">
            {unlockedNow.items.map((a, i) => (
              <li key={a.key} className="card flex items-center gap-3 p-3 animate-rise" style={{ animationDelay: `${Math.min(i, 5) * 80}ms` }}>
                <AchievementBadge tier={a.tier} className="size-11" />
                <div className="min-w-0 flex-1">
                  <p className="font-serif text-lg font-semibold">{achievementName(t, a.ruleId)}</p>
                  <p className="text-sm text-ink-soft">{achievementDescription(t, a.ruleId, a.textId ? titles.get(a.textId) : undefined)}</p>
                  <p className="mt-0.5 font-serif text-sm text-ink italic">{achievementQuip(t, a.ruleId)}</p>
                </div>
                <span className="tabular text-sm font-semibold text-gold-ink">+{a.xp}</span>
              </li>
            ))}
          </ul>
          {unlockedNow.folded > 0 && <p className="mt-2 text-sm text-ink-soft">{t('summary.moreMilestones', { count: unlockedNow.folded })}</p>}
        </section>
      )}

      {(recitations.length > 0 || reviewsOff) && (
        <section aria-labelledby="review-title" className="mt-8 text-left">
          <h2 id="review-title" className="text-2xl font-semibold">
            {t('review.howItWent')}
          </h2>
          {recitations.length > 0 ? (
            <>
              <p className="mt-1 mb-3 text-sm text-ink-soft">{t('review.howItWentHint')}</p>
              <div className="space-y-3">
                {recitations.map((recitation, index) => (
                  <RecitationReview key={recitation.id} recitation={recitation} heading="title" open={index === 0} />
                ))}
              </div>
            </>
          ) : (
            <div className="mt-3">
              <ReviewNeedsTranscripts />
            </div>
          )}
        </section>
      )}

      {/* The result is worth passing on while it is fresh: after the numbers, the peak and how it went. */}
      {summary.accepted > 0 && (
        <section className="card mt-6 p-4 text-left">
          <p className="mb-3 text-sm text-ink-soft">{t('share.sessionInvite')}</p>
          <ShareSessionButton
            variant="gold"
            size="md"
            block
            character={app.character}
            session={{
              title: run.title,
              accepted: summary.accepted,
              total: summary.total,
              firstTryRate: summary.firstTryRate,
              xp: run.xpEarned,
              streak,
              bibleShare: bible && !isDeuterocanonical(bible.book) ? bibleShare : undefined,
            }}
          />
          {shareable && (
            <div className="mt-4 border-t border-line pt-4">
              <p className="mb-3 text-sm text-ink-soft">{t('sharePrayer.summaryInvite')}</p>
              <PrayerShareButton textId={shareable} label={t('sharePrayer.summaryButton')} size="md" block />
            </div>
          )}
        </section>
      )}

      {/* Just after the app has done something for someone: the support window, once. */}
      <SupportBanner dayKey={today} className="mt-10 text-left" />
      <InstallOffer moment="summary" enabled={justEnded} />

      {/* The next step stays in the thumb zone however long the page gets: one main action, one round one. */}
      <div className="sticky bottom-0 z-10 -mx-5 mt-8 flex items-center gap-3 bg-gradient-to-t from-paper via-paper/95 to-transparent px-5 pt-6 pb-[max(env(safe-area-inset-bottom),1rem)] sm:-mx-6 sm:px-6">
        {bible ? (
          <>
            <Link to="/" aria-label={t('summary.home')} title={t('summary.home')} className={buttonClasses({ variant: 'secondary', size: 'lg', className: 'w-14 shrink-0 px-0' })}>
              <Icon name="house-simple" size={22} />
            </Link>
            <Button
              size="lg"
              icon="play"
              iconFill
              className="flex-1"
              disabled={startingNext}
              onClick={async () => {
                setStartingNext(true)
                try {
                  const next = await startNextReading(t, bible.translation)
                  navigate(next ? `/play/${next.id}` : '/bible', { replace: true })
                } catch {
                  toast({ kind: 'error', title: t('bible.loadError') })
                  setStartingNext(false)
                }
              }}
            >
              {t('summary.nextReading')}
            </Button>
          </>
        ) : (
          <>
            {/* A novena is prayed once a day: again is on its own screen. */}
            {again && !novena && (
              <button
                type="button"
                aria-label={t('summary.again')}
                title={t('summary.again')}
                disabled={startingNext}
                className={buttonClasses({ variant: 'secondary', size: 'lg', className: 'w-14 shrink-0 px-0' })}
                onClick={async () => {
                  setStartingNext(true)
                  const next = await startRun(again)
                  navigate(`/play/${next.id}`, { replace: true })
                }}
              >
                <Icon name="arrow-counter-clockwise" size={22} />
              </button>
            )}
            {nextPart ? (
              <>
                <Link to="/" aria-label={t('summary.home')} title={t('summary.home')} className={buttonClasses({ variant: 'secondary', size: 'lg', className: 'w-14 shrink-0 px-0' })}>
                  <Icon name="house-simple" size={22} />
                </Link>
                <Button
                  size="lg"
                  icon="play"
                  iconFill
                  className="flex-1"
                  disabled={startingNext}
                  onClick={async () => {
                    setStartingNext(true)
                    const next = await startRun({ kind: 'text', textId: nextPart.id })
                    navigate(`/play/${next.id}`, { replace: true })
                  }}
                >
                  {t('summary.nextPart')}
                </Button>
              </>
            ) : course ? (
              <>
                <Link to="/" aria-label={t('summary.home')} title={t('summary.home')} className={buttonClasses({ variant: 'secondary', size: 'lg', className: 'w-14 shrink-0 px-0' })}>
                  <Icon name="house-simple" size={22} />
                </Link>
                <ButtonLink to={nextLesson ? `/course/${nextLesson.id}` : '/course'} size="lg" icon="book-open-text" className="flex-1">
                  {nextLesson === null
                    ? t('summary.courseDone')
                    : nextLesson?.id === course.lesson
                      ? t('summary.backToLesson')
                      : t('summary.nextLesson')}
                </ButtonLink>
              </>
            ) : novena ? (
              <>
                <Link to="/" aria-label={t('summary.home')} title={t('summary.home')} className={buttonClasses({ variant: 'secondary', size: 'lg', className: 'w-14 shrink-0 px-0' })}>
                  <Icon name="house-simple" size={22} />
                </Link>
                <ButtonLink to={`/novenas/${novena.id}`} size="lg" icon="church" className="flex-1">
                  {t('summary.toNovena')}
                </ButtonLink>
              </>
            ) : experiment ? (
              <>
                <Link to="/" aria-label={t('summary.home')} title={t('summary.home')} className={buttonClasses({ variant: 'secondary', size: 'lg', className: 'w-14 shrink-0 px-0' })}>
                  <Icon name="house-simple" size={22} />
                </Link>
                <ButtonLink to={`/experiments/${experiment.id}`} size="lg" icon="hourglass" className="flex-1">
                  {t('experiment.toExperiment')}
                </ButtonLink>
              </>
            ) : (
              <ButtonLink to="/" size="lg" icon="house-simple" className="flex-1">
                {t('summary.home')}
              </ButtonLink>
            )}
          </>
        )}
      </div>
    </main>
    </>
  )
}
