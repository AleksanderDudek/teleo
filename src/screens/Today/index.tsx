import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { Avatar } from '@/components/brand/Avatar'
import { GuideBubble } from '@/components/brand/GuideBubble'
import { GoldenQuarterHour } from '@/components/GoldenQuarterHour'
import { LevelBar } from '@/components/LevelBar'
import { ShareDayButton } from '@/components/share/ShareDayButton'
import { sharedMinutes } from '@/components/share/shareText'
import { Icon } from '@/components/icons/Icon'
import { InstallChip, InstallOffer } from '@/components/install/InstallSheet'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { IconHalo } from '@/components/ui/IconHalo'
import { PageHeader } from '@/components/ui/PageHeader'
import { ProgressBar, ProgressRing } from '@/components/ui/Progress'
import { ACHIEVEMENT_RULES, nextStreakGoal } from '@/domain/gamification'
import { boardTop, friendsBoard } from '@/domain/leaderboard/friends'
import { weekKey } from '@/domain/leaderboard/periods'
import { partTopic } from '@/domain/text/sets'
import { dayKeyToLocalDate } from '@/domain/time/dayKey'
import { shouldOfferTour } from '@/domain/tour/tour'
import { useTodayTasks } from '@/hooks/useTasks'
import { useToday } from '@/hooks/useToday'
import { TaskCard } from '@/screens/Tasks/TaskCard'
import { resumeRun, SessionError, startRun } from '@/services/sessions'
import { updateGameState, updateMeta } from '@/services/settings'
import { useSettingsStore } from '@/stores/settings'
import { toast } from '@/stores/ui'
import { cn } from '@/lib/cn'
import { BibleCard } from '@/screens/Bible/BibleCard'
import { CourseCard } from '@/screens/Course/CourseCard'
import { useBibleShare } from '@/screens/Bible/useBible'

const BACKUP_EVERY_MS = 30 * 86_400_000

function greetingKey(hour: number) {
  if (hour >= 4 && hour < 11) return 'today.greetingMorning' as const
  if (hour >= 18 || hour < 4) return 'today.greetingEvening' as const
  return 'today.greetingDay' as const
}

export default function Today() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const app = useSettingsStore((s) => s.app)
  const game = useSettingsStore((s) => s.game)
  const meta = useSettingsStore((s) => s.meta)
  const data = useToday(app.dayStartHour, app.uiLang)
  const tasks = useTodayTasks()
  const bibleShare = useBibleShare()
  const [now] = useState(() => Date.now())
  const [starting, setStarting] = useState(false)

  if (!data) return null
  const done = data.todayStats?.segmentsAccepted ?? 0
  const left = Math.max(0, app.dailyGoal - done)
  const streakGoal = nextStreakGoal(data.streak.current, ACHIEVEMENT_RULES)
  const date = new Intl.DateTimeFormat(i18n.language, { weekday: 'long', day: 'numeric', month: 'long' }).format(dayKeyToLocalDate(data.today))
  const lastBackup = meta.lastBackupAt ?? meta.installedAt
  const showBackup =
    data.hasActivity && now - lastBackup > BACKUP_EVERY_MS && now - (meta.backupReminderSnoozedAt ?? 0) > BACKUP_EVERY_MS
  const tourPending = shouldOfferTour({ onboardingCompleted: app.onboardingCompleted, tourVersion: meta.tourVersion, pathname: '/' })

  // Start follows what the person set up: an unfinished run, then a task still due today, then their session
  // (DECISIONS #128) — a task made a minute ago must not lose to the pinned morning set.
  const startTask = data.start.kind === 'resume' ? undefined : tasks?.find((view) => view.text && view.progress.remainingToday > 0)
  // Start already offers this session: listing it again under Pinned would be a second way to the same thing (#161).
  const startsTemplate = !startTask && data.start.kind === 'template' ? data.start.template?.id : undefined
  const pinned = data.pinned.filter(({ template }) => template.id !== startsTemplate)
  // Real signals only (no server, DECISIONS #161): friends whose cards came through links, and you, this week.
  const friendRows =
    data.friends.length > 0
      ? boardTop(
          friendsBoard(
            { name: app.displayName.trim() || t(`characters.${app.character}`), character: app.character, points: data.weekPoints },
            data.friends,
            'week',
            weekKey(data.today),
          ),
          3,
        )
      : []
  const next = data.continueSet?.next

  const begin = async () => {
    setStarting(true)
    try {
      const { start } = data
      if (start.kind === 'resume' && start.run) {
        await resumeRun(start.run.id)
        return navigate(`/play/${start.run.id}`)
      }
      const run = startTask
        ? await startRun({ kind: 'task', taskId: startTask.task.id })
        : start.kind === 'template' && start.template
          ? await startRun({ kind: 'template', templateId: start.template.id })
          : await startRun({ kind: 'daily', title: t('today.dailyTitle') })
      navigate(`/play/${run.id}`)
    } catch (error) {
      if (error instanceof SessionError) toast({ kind: 'info', title: t('today.nothingToStart') })
      else throw error
    } finally {
      setStarting(false)
    }
  }

  const startHint = startTask?.text
    ? t('today.taskHint', { name: startTask.text.title, count: startTask.progress.remainingToday })
    : data.start.kind === 'resume' && data.start.run
      ? t('today.resumeHint', {
          name: data.start.run.title,
          done: data.start.run.entries.filter((e) => e.status !== 'pending').length,
          total: data.start.run.plan.length,
        })
      : data.start.kind === 'template' && data.start.template
        ? t('today.startHint', { name: data.start.template.name, count: data.start.segmentCount })
        : t('today.dailyTitle')

  const freezeDays = game.pendingFreezeNotice
    .map((day) => new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long' }).format(dayKeyToLocalDate(day)))
    .join(', ')

  const guide = !data.hasTexts ? t('today.guideEmpty') : left === 0 ? t('today.guideDone') : done === 0 ? t('today.guideStart') : t('today.guideLeft', { count: left })

  return (
    <>
      <PageHeader
        rubric={date}
        title={t(greetingKey(new Date(now).getHours()))}
        actions={
          <>
            <InstallChip />
            <Link
              to="/settings?section=character"
              aria-label={t('today.yourCharacter', { name: t(`characters.${app.character}`) })}
              className="rounded-full transition-transform hover:-translate-y-0.5"
            >
              <Avatar id={app.character} size={48} decorative />
            </Link>
          </>
        }
      />
      {/* An in-app browser hears where to go before anything is done here; after the tour's invitation (#140). */}
      <InstallOffer moment="today" enabled={!tourPending} />

      {game.pendingFreezeNotice.length > 0 && (
        <Card className="mb-4 flex items-start gap-3 border-frost/40 bg-frost-soft animate-rise">
          <IconHalo icon="shield-cross" tone="frost" size={36} iconSize={20} className="-mt-1" />
          <p className="flex-1 text-sm font-medium text-ink">{t('today.freezeNotice', { count: game.pendingFreezeNotice.length, days: freezeDays })}</p>
          <Button size="sm" variant="ghost" onClick={() => void updateGameState({ pendingFreezeNotice: [] })}>
            {t('common.close')}
          </Button>
        </Card>
      )}

      <section data-tour="goal" className="card card-framed relative overflow-hidden p-6 animate-rise">
        <div aria-hidden className="pointer-events-none absolute -top-20 -right-16 size-56 rounded-full bg-gold-soft/60 blur-3xl" />
        <div className="relative flex items-center justify-between gap-6">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <IconHalo icon="candle" size={52} iconSize={26} />
              <div>
                <p className="text-4xl leading-none font-semibold">{data.streak.current}</p>
                <p className="mt-1 text-sm font-semibold text-ink-soft">
                  {data.streak.current > 0 ? t('today.streak', { count: data.streak.current }) : t('today.streakZero')}
                </p>
              </div>
            </div>
            {data.streak.atRisk && <p className="mt-3 text-sm text-near">{t('today.atRisk')}</p>}
            {/* The next streak goal — 2, 3, 4… days in a row — keeps a goal in sight (DECISIONS #165). */}
            {streakGoal && data.streak.current > 0 && (
              <p className="mt-3 text-sm font-medium text-ink-soft">{t('today.streakGoal', { days: streakGoal.days, count: streakGoal.left })}</p>
            )}
            {game.freezesAvailable > 0 && (
              <p className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-frost">
                <Icon name="shield-cross" size={16} tone="plain" /> {t('today.freezes', { count: game.freezesAvailable })}
              </p>
            )}
          </div>
          <ProgressRing value={done} max={app.dailyGoal} label={t('today.goal')} size={120}>
            <span className="block text-3xl leading-none font-semibold">{done}</span>
            <span className="tabular block text-xs font-semibold text-ink-soft">/ {app.dailyGoal}</span>
          </ProgressRing>
        </div>
        <p className="relative mt-4 text-sm font-medium text-ink-soft">
          {t('today.goal')}: {left === 0 ? t('today.goalDone') : t('today.goalLeft', { count: left })}
        </p>
        {data.hasActivity && (
          <>
            <div aria-hidden className="gilt-rule relative my-4" />
            <GoldenQuarterHour readingMs={data.todayStats?.readingMs ?? 0} className="relative" />
          </>
        )}
      </section>

      <div data-tour="start" className="mt-6 animate-rise [animation-delay:80ms]">
        <Button
          size="hero"
          block
          disabled={starting || (!data.hasTexts && data.start.kind === 'daily' && !startTask)}
          onClick={() => void begin()}
          icon={data.start.kind === 'resume' ? 'arrow-counter-clockwise' : 'play'}
          iconFill={data.start.kind !== 'resume'}
        >
          {data.start.kind === 'resume' ? t('today.resume') : t('today.start')}
        </Button>
        <p className="mt-2 text-center text-sm text-ink-soft">{data.hasTexts || data.start.kind !== 'daily' ? startHint : t('today.nothingToStart')}</p>
      </div>

      <GuideBubble mood="welcome" size={92} compact className="mt-6 animate-rise [animation-delay:110ms]">
        {guide}
      </GuideBubble>

      {tasks && tasks.length > 0 && (
        <section className="mt-8" aria-labelledby="today-tasks">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 id="today-tasks" className="text-2xl font-semibold">
              {t('today.tasks')}
            </h2>
            <Link to="/tasks" className="-my-3 py-3 text-sm font-semibold text-primary underline-offset-4 hover:underline">
              {t('today.allTasks')}
            </Link>
          </div>
          <ul className="space-y-3">
            {tasks.map((view) => (
              <li key={view.task.id}>
                {/* Start is the one lit button here (DECISIONS #161): the tasks' own Say stays secondary. */}
                <TaskCard view={view} quiet />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* A prayer in parts left half-way asks to be carried on (DECISIONS #161, Zeigarnik). */}
      {data.continueSet && next?.set && (
        <section className="mt-8" aria-labelledby="today-continue">
          <h2 id="today-continue" className="mb-3 text-2xl font-semibold">
            {t('today.continueHeading')}
          </h2>
          <Link to={`/library/${encodeURIComponent(next.id)}`} className="card card-lift flex items-center gap-4 p-4">
            <IconHalo icon="stack" tone="lapis" size={44} iconSize={22} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-serif text-lg font-semibold">{data.continueSet.title}</span>
              <span className="block truncate text-sm text-ink-soft">
                {t('today.continueNext', { part: next.set.part, parts: next.set.parts, topic: partTopic(next.title, next.set) })}
              </span>
              <ProgressBar
                className="mt-2 h-1.5"
                value={data.continueSet.said}
                max={data.continueSet.parts}
                label={t('today.continueSaid', { said: data.continueSet.said, parts: data.continueSet.parts })}
              />
            </span>
            <Icon name="caret-right" size={20} className="shrink-0 text-ink-faint" />
          </Link>
        </section>
      )}

      {/* The course: its next lesson, read and then prayed (DECISIONS #163). */}
      <CourseCard className="mt-8" />

      {/* Points and levels appear once there is something to count: day 0 shows only what to do (DECISIONS #128). */}
      {data.hasActivity && (
        <Card className="mt-6 animate-rise [animation-delay:140ms]">
          <LevelBar totalXp={game.totalXp} />
        </Card>
      )}

      {done > 0 && (
        <ShareDayButton
          className="mt-4"
          character={app.character}
          day={{
            dayKey: data.today,
            minutes: sharedMinutes(data.todayStats?.readingMs ?? 0),
            sentences: done,
            streak: data.streak.current,
            points: data.todayStats?.xp ?? 0,
            bibleShare,
          }}
        />
      )}

      {friendRows.length > 0 && (
        <section aria-labelledby="today-friends" className="card mt-6 p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id="today-friends" className="font-serif text-xl font-semibold">
              {t('today.friendsHeading')}
            </h2>
            <Link
              to="/progress?section=leaderboard"
              className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-primary underline-offset-4 hover:underline"
            >
              {t('leaderboard.title')}
              <Icon name="caret-right" size={14} />
            </Link>
          </div>
          <ol className="mt-2 space-y-2">
            {friendRows.map((row) => (
              <li key={row.id} className={cn('flex items-center gap-3 rounded-2xl px-2 py-1.5', row.me && 'bg-gold-soft/50')}>
                <span className="tabular w-5 text-right text-sm font-bold text-gold-ink">{row.place}</span>
                <Avatar id={row.character} size={32} decorative />
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {row.name}
                  {row.me && <span className="ml-1.5 text-xs font-medium text-ink-soft">{t('leaderboard.you')}</span>}
                </span>
                <span className="tabular text-sm font-semibold text-ink-soft">{t('leaderboard.points', { points: Math.round(row.points) })}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {(bibleShare !== undefined || app.contentFocus === 'prayers' || app.contentFocus === 'both') && (
        <BibleCard className="mt-6" />
      )}

      {showBackup && (
        <Card className="mt-6 border-gold/50">
          <p className="font-serif text-xl font-semibold">{t('today.backupTitle')}</p>
          <p className="mt-1 text-sm text-ink-soft">{t('today.backupBody')}</p>
          <div className="mt-3 flex gap-2">
            <ButtonLink size="sm" to="/settings/data">
              {t('today.backupAction')}
            </ButtonLink>
            <Button size="sm" variant="ghost" onClick={() => void updateMeta({ backupReminderSnoozedAt: Date.now() })}>
              {t('today.later')}
            </Button>
          </div>
        </Card>
      )}

      {pinned.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-2xl font-semibold">{t('today.pinned')}</h2>
          <ul className="space-y-3">
            {pinned.map(({ template, segmentCount }) => (
              <li key={template.id}>
                <button
                  type="button"
                  onClick={async () => {
                    const run = await startRun({ kind: 'template', templateId: template.id })
                    navigate(`/play/${run.id}`)
                  }}
                  className="card card-lift flex w-full items-center gap-4 p-4 text-left"
                >
                  <IconHalo icon="play" tone="lapis" size={44} iconSize={18} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-serif text-lg font-semibold">{template.name}</span>
                    <span className="block text-sm text-ink-soft">{t('counts.segments', { count: segmentCount })}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.hasTexts && (
        <section className="mt-8">
          <Card className="flex items-start gap-4">
            <IconHalo icon="mandorla-star" size={44} iconSize={22} />
            <div className="min-w-0 flex-1">
              <h2 className="font-serif text-xl font-semibold">{t('today.daily')}</h2>
              <p className="mt-1 text-sm text-ink-soft">{t('today.dailyBody')}</p>
              <Button
                size="sm"
                variant="secondary"
                className="mt-3"
                onClick={async () => {
                  try {
                    const run = await startRun({ kind: 'daily', title: t('today.dailyTitle') })
                    navigate(`/play/${run.id}`)
                  } catch (error) {
                    if (error instanceof SessionError) toast({ kind: 'info', title: t('today.nothingToStart') })
                    else throw error
                  }
                }}
              >
                {t('today.dailyStart')}
              </Button>
            </div>
          </Card>
        </section>
      )}
    </>
  )
}
