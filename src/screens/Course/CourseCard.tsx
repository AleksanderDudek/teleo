import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Icon } from '@/components/icons/Icon'
import { IconHalo } from '@/components/ui/IconHalo'
import { ProgressBar } from '@/components/ui/Progress'
import { useAppSettings } from '@/stores/settings'
import { useCourse, useCourseLang, useCourseRows } from './useCourse'

/**
 * Today: the course — the next lesson, one tap away. Shown to those who pray (or have begun the course) until the
 * last lesson is done; a quiet card, Start stays the screen's one lit button (DECISIONS #161).
 */
export function CourseCard({ className }: { className?: string }) {
  const { t } = useTranslation()
  const { contentFocus } = useAppSettings()
  const rows = useCourseRows(useCourseLang())
  const shown = rows !== undefined && (rows.length > 0 || contentFocus === 'prayers' || contentFocus === 'both')
  const { content, summary } = useCourse(shown)
  if (!shown || !content || !summary?.next) return null
  const { next } = summary
  return (
    <section className={className} aria-labelledby="today-course">
      <h2 id="today-course" className="mb-3 text-2xl font-semibold">
        {summary.done === 0 ? t('course.todayHeadingStart') : t('course.todayHeadingContinue')}
      </h2>
      <Link to={`/course/${next.lesson.id}`} className="card card-lift flex items-center gap-4 p-4">
        <IconHalo icon="book-open-text" size={44} iconSize={22} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-semibold text-gold-ink">{content.title}</span>
          <span className="block font-serif text-lg leading-snug font-semibold">{next.lesson.title}</span>
          <span className="block truncate text-sm text-ink-soft">{t('course.lessonOf', { number: next.number, total: summary.total })}</span>
          {summary.done > 0 && (
            <ProgressBar
              className="mt-2 h-1.5"
              tone="gold"
              value={summary.done}
              max={summary.total}
              label={t('course.progress', { done: summary.done, total: summary.total })}
            />
          )}
        </span>
        <Icon name="caret-right" size={20} className="shrink-0 text-ink-faint" />
      </Link>
    </section>
  )
}
