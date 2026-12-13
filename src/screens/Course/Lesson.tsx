import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { Icon } from '@/components/icons/Icon'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { lessonPlace, lessonPrayer, prayerMinutes, readingMinutes } from '@/domain/course/progress'
import { useAppSettings } from '@/stores/settings'
import { toast } from '@/stores/ui'
import { Reading } from './Reading'
import { startLesson, useCourse, useCourseLang } from './useCourse'

/**
 * One lesson: read for two or three minutes, then pray for two or three — aloud, sentence by sentence, checked like
 * any prayer (DECISIONS #163). Every lesson is open; the course only suggests the order.
 */
export default function Lesson() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { lessonId = '' } = useParams()
  const lang = useCourseLang()
  const { grammaticalForm } = useAppSettings()
  const { content, rows, error } = useCourse()
  const [starting, setStarting] = useState(false)

  if (error) {
    return (
      <>
        <PageHeader backTo="/course" title={t('course.title')} />
        <p className="rounded-2xl bg-bad-soft px-4 py-3 text-bad">{t('course.loadError')}</p>
      </>
    )
  }
  if (!content || !rows) return null
  const place = lessonPlace(content, lessonId)
  if (!place) {
    return (
      <>
        <PageHeader backTo="/course" title={t('course.notFound')} />
        <Link to="/course" className="font-semibold text-primary underline-offset-4 hover:underline">
          {t('course.backToCourse')}
        </Link>
      </>
    )
  }

  const { lesson, number, total, module, previous, next } = place
  const done = rows.find((row) => row.lessonId === lesson.id)
  const doneOn = done ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(done.completedAt) : undefined

  const pray = async () => {
    setStarting(true)
    try {
      const run = await startLesson(t, content, lesson.id)
      navigate(`/play/${run.id}`)
    } catch {
      toast({ kind: 'error', title: t('course.startError') })
      setStarting(false)
    }
  }

  return (
    <>
      <PageHeader
        backTo="/course"
        rubric={module ? t('course.lessonInModule', { number, total, module: module.title }) : t('course.lessonOf', { number, total })}
        title={lesson.title}
        subtitle={t('course.minutes', { read: readingMinutes(lesson, lang), pray: prayerMinutes(lesson, lang) })}
      />

      <section aria-labelledby="lesson-read" className="mt-2">
        <h2 id="lesson-read" className="rubric mb-3">
          {t('course.readHeading')}
        </h2>
        <Reading blocks={lesson.reading} titles={new Map(content.lessons.map((l) => [l.id, l.title]))} />
      </section>

      <div className="gilt-rule my-8" />

      <section aria-labelledby="lesson-pray">
        <h2 id="lesson-pray" className="rubric mb-3">
          {t('course.prayHeading')}
        </h2>
        <Card framed>
          <div className="flex items-start gap-3">
            <Icon name="hands-praying" size={28} className="mt-0.5 shrink-0 text-gold-ink" />
            <div className="min-w-0 flex-1">
              <p className="font-serif text-2xl font-semibold">{lesson.prayerTitle ?? lesson.title}</p>
              <p className="mt-2 text-base text-ink">{lesson.task}</p>
            </div>
          </div>
          <Button size="hero" block icon="play" iconFill className="mt-5" disabled={starting} onClick={() => void pray()}>
            {done ? t('course.prayAgain') : t('course.pray')}
          </Button>
          {doneOn && (
            <p className="mt-3 flex items-center justify-center gap-1.5 text-sm font-semibold text-ok">
              <Icon name="check-circle" size={16} />
              {t('course.doneOn', { date: doneOn })}
            </p>
          )}
          <details className="mt-4 text-left">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary">{t('course.prayerWords')}</summary>
            <ol className="mt-2 space-y-1.5 font-serif text-lg leading-snug text-ink">
              {lessonPrayer(lesson, grammaticalForm).map((sentence, index) => (
                <li key={index}>{sentence}</li>
              ))}
            </ol>
          </details>
        </Card>

        <div className="mt-4 flex items-start gap-3 rounded-2xl bg-sunk px-4 py-3">
          <Icon name="sun-horizon" size={22} className="mt-0.5 shrink-0 text-gold-ink" />
          <p>
            <span className="block text-xs font-semibold tracking-wide text-ink-soft uppercase">{t('course.todayHeading')}</span>
            <span className="mt-0.5 block text-ink">{lesson.today}</span>
          </p>
        </div>
      </section>

      <nav aria-label={t('course.lessonsNav')} className="mt-8 grid grid-cols-2 gap-3">
        {previous ? (
          <Link to={`/course/${previous.id}`} className="card card-lift flex min-h-14 items-center gap-2 px-3 py-2 text-left">
            <Icon name="caret-left" size={18} className="shrink-0 text-ink-faint" />
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-ink-soft">{t('course.previous')}</span>
              <span className="block truncate font-serif font-semibold">{previous.title}</span>
            </span>
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link to={`/course/${next.id}`} className="card card-lift flex min-h-14 items-center justify-end gap-2 px-3 py-2 text-right">
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-ink-soft">{t('course.next')}</span>
              <span className="block truncate font-serif font-semibold">{next.title}</span>
            </span>
            <Icon name="caret-right" size={18} className="shrink-0 text-ink-faint" />
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </>
  )
}
