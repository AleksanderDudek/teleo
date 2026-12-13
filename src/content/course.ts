import type { CourseContent } from '@/domain/course/types'
import type { Lang } from '@/domain/types'

/**
 * The course *Biblical Truths of God* (DECISIONS #163): one chunk per language, loaded only when the course, its card
 * on Today or a lesson's summary needs it — never at start-up.
 */
export async function loadCourse(lang: Lang): Promise<CourseContent> {
  // JSON imports widen literal types; `course.test.ts` validates the data.
  const chunk = lang === 'pl' ? await import('./course/pl.json') : await import('./course/en.json')
  return chunk.default as CourseContent
}
