import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Icon } from '@/components/icons/Icon'
import { ArchFrame } from '@/components/ui/ArchFrame'
import { ButtonLink } from '@/components/ui/Button'
import { IconHalo } from '@/components/ui/IconHalo'
import { PageHeader } from '@/components/ui/PageHeader'
import { ProgressBar, ProgressRing } from '@/components/ui/Progress'
import { prayerMinutes, readingMinutes, type LessonEntry } from '@/domain/course/progress'
import { cn } from '@/lib/cn'
import { useCourse, useCourseLang } from './useCourse'

const STEPS = [
  { icon: 'book-open-text', key: 'stepRead' },
  { icon: 'hands-praying', key: 'stepPray' },
  { icon: 'sun-horizon', key: 'stepToday' },
] as const

function LessonRow({ entry, next }: { entry: LessonEntry; next: boolean }) {
  const { t } = useTranslation()
  const { lesson, number, done } = entry
  return (
    <li>
      <Link
        to={`/course/${lesson.id}`}
        aria-current={next ? 'step' : undefined}
        className={cn('flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2 hover:bg-sunk', next && 'bg-gold-soft/50')}
      >
        {done ? (
          <IconHalo icon="check" size={36} iconSize={18} />
        ) : (
          <span className={cn('halo tabular text-sm font-bold', !next && 'halo-sunk')} style={{ width: 36, height: 36 }}>
            {number}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-lg leading-snug font-semibold">{lesson.title}</span>
          {lesson.prayerTitle && <span className="block text-sm text-ink-soft">{lesson.prayerTitle}</span>}
        </span>
        {next ? (
          <span className="shrink-0 text-xs font-semibold text-gold-ink">{t('course.nextMark')}</span>
        ) : done ? (
          <span className="sr-only">{t('course.lessonDone')}</span>
        ) : null}
        <Icon name="caret-right" size={18} className="shrink-0 text-ink-faint" />
      </Link>
    </li>
  )
}

/** The course *Biblical Truths of God*: a few minutes' reading and a prayer said aloud, lesson by lesson. */
export default function Course() {
  const { t } = useTranslation()
  const lang = useCourseLang()
  const { content, summary, error } = useCourse()
  const next = summary?.next

  return (
    <>
      <PageHeader backTo="/library" rubric={t('course.rubric')} title={content?.title ?? t('course.title')} subtitle={t('course.lead')} />

      {error && <p className="mt-2 rounded-2xl bg-bad-soft px-4 py-3 text-bad">{t('course.loadError')}</p>}

      {summary && (
        <ArchFrame glow className="mt-6 px-5 pt-8 pb-6 text-center">
          <div className="flex justify-center">
            <ProgressRing value={summary.done} max={summary.total} size={148} label={t('course.progress', { done: summary.done, total: summary.total })}>
              <span className="block text-3xl leading-none font-semibold tabular">{summary.done}</span>
              <span className="mt-1 block text-xs font-semibold text-ink-soft">{t('course.ofLessons', { total: summary.total })}</span>
            </ProgressRing>
          </div>
          {next ? (
            <div className="mt-5">
              <p className="rubric">{t('course.lessonOf', { number: next.number, total: summary.total })}</p>
              <p className="mt-1 font-serif text-2xl font-semibold">{next.lesson.title}</p>
              <p className="mt-1 text-sm text-ink-soft">
                {t('course.minutes', { read: readingMinutes(next.lesson, lang), pray: prayerMinutes(next.lesson, lang) })}
              </p>
              <ButtonLink to={`/course/${next.lesson.id}`} size="hero" block icon="book-open-text" className="mt-4">
                {summary.done === 0 ? t('course.begin') : t('course.continue')}
              </ButtonLink>
            </div>
          ) : (
            <p className="mt-5 font-serif text-xl font-semibold text-gold-ink">{t('course.allDone')}</p>
          )}
        </ArchFrame>
      )}

      {/* The rhythm of every lesson, told once before the first. */}
      {summary && summary.done < 3 && (
        <section className="mt-8" aria-labelledby="course-how">
          <h2 id="course-how" className="mb-3 text-2xl font-semibold">
            {t('course.howHeading')}
          </h2>
          <ol className="space-y-3">
            {STEPS.map((step, index) => (
              <li key={step.key} className="flex items-start gap-3">
                <IconHalo icon={step.icon} size={40} iconSize={20} />
                <span className="min-w-0 flex-1 pt-1">
                  <span className="block font-semibold">
                    {index + 1}. {t(`course.${step.key}`)}
                  </span>
                  <span className="block text-sm text-ink-soft">{t(`course.${step.key}Body`)}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {summary && (
        <section className="mt-8" aria-labelledby="course-modules">
          <h2 id="course-modules" className="mb-3 text-2xl font-semibold">
            {t('course.modulesHeading')}
          </h2>
          <div className="space-y-3">
            {summary.modules.map((part) => {
              const holdsNext = part.lessons.some((entry) => entry.lesson.id === next?.lesson.id)
              const complete = part.done === part.lessons.length
              return (
                <details key={part.module.id} open={holdsNext} className="card group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1">
                      <span className="rubric block">{t('course.moduleNumber', { number: part.number })}</span>
                      <span className="block font-serif text-xl font-semibold">{part.module.title}</span>
                      <span className="block text-sm text-ink-soft">{part.module.lead}</span>
                      <ProgressBar
                        className="mt-2 h-1.5"
                        tone="gold"
                        value={part.done}
                        max={part.lessons.length}
                        label={t('course.moduleProgress', { done: part.done, total: part.lessons.length })}
                      />
                    </span>
                    {complete ? (
                      <Icon name="crown-jewel" size={20} label={t('course.moduleDone')} className="shrink-0 text-gold-ink" />
                    ) : (
                      <span className="shrink-0 text-xs font-semibold text-ink-soft tabular">
                        {part.done}/{part.lessons.length}
                      </span>
                    )}
                    <Icon name="caret-down" size={18} className="shrink-0 text-ink-faint transition-transform group-open:rotate-180" />
                  </summary>
                  <ul className="space-y-1 px-1 pb-2">
                    {part.lessons.map((entry) => (
                      <LessonRow key={entry.lesson.id} entry={entry} next={entry.lesson.id === next?.lesson.id} />
                    ))}
                  </ul>
                </details>
              )
            })}
          </div>
        </section>
      )}

      <p className="mt-10 text-xs text-ink-soft">{t('course.scriptureSource')}</p>
    </>
  )
}
