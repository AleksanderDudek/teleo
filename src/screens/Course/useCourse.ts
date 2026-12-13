import type { TFunction } from 'i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { loadCourse } from '@/content/course'
import { db } from '@/db/schema'
import type { CourseLessonRow, SessionRun } from '@/db/types'
import { courseSummary, lessonPlace, nextLesson, type CourseSummary } from '@/domain/course/progress'
import type { CourseContent, CourseLesson } from '@/domain/course/types'
import type { Lang } from '@/domain/types'
import { startLessonPrayer } from '@/services/course'
import { useSettingsStore } from '@/stores/settings'

/** The course in the interface language (one language at a time). */
export const useCourseLang = (): Lang => useSettingsStore((s) => s.app.uiLang)

const loaded = new Map<Lang, Promise<CourseContent>>()

/** The course chunk, loaded once per language; a failed load is tried again next time. */
export function courseContent(lang: Lang): Promise<CourseContent> {
  let pending = loaded.get(lang)
  if (!pending) {
    pending = loadCourse(lang)
    pending.catch(() => loaded.delete(lang))
    loaded.set(lang, pending)
  }
  return pending
}

export interface Loaded<T> {
  data?: T
  error: boolean
}

export function useCourseContent(lang: Lang, enabled = true): Loaded<CourseContent> {
  const [state, setState] = useState<Loaded<CourseContent> & { lang?: Lang }>({ error: false })
  useEffect(() => {
    if (!enabled) return
    let live = true
    courseContent(lang).then(
      (data) => live && setState({ data, error: false, lang }),
      () => live && setState({ error: true, lang }),
    )
    return () => {
      live = false
    }
  }, [lang, enabled])
  return state.lang === lang ? state : { error: false }
}

/** The finished lessons of a language, kept live. */
export function useCourseRows(lang: Lang): CourseLessonRow[] | undefined {
  return useLiveQuery(() => db.courseLessons.where('lang').equals(lang).toArray(), [lang])
}

export interface CourseState {
  content?: CourseContent
  rows?: CourseLessonRow[]
  summary?: CourseSummary
  error: boolean
}

/** The course and where someone stands in it. */
export function useCourse(enabled = true): CourseState {
  const lang = useCourseLang()
  const content = useCourseContent(lang, enabled)
  const rows = useCourseRows(lang)
  const summary = content.data && rows ? courseSummary(content.data, rows) : undefined
  return { content: content.data, rows, summary, error: content.error }
}

/** The name of a lesson's prayer in the player, the summary and the history: "Lesson 1 · The Sinner's Prayer". */
export function lessonPrayerTitle(t: TFunction, number: number, lesson: CourseLesson): string {
  return t('course.prayerName', { number, title: lesson.prayerTitle ?? lesson.title })
}

/** Writes the lesson's prayer in the speaker's form and starts it. */
export async function startLesson(t: TFunction, content: CourseContent, lessonId: string): Promise<SessionRun> {
  const place = lessonPlace(content, lessonId)
  if (!place) throw new Error(`Unknown lesson: ${lessonId}`)
  return startLessonPrayer({
    lang: content.lang,
    lesson: place.lesson,
    number: place.number,
    of: place.total,
    title: lessonPrayerTitle(t, place.number, place.lesson),
  })
}

/**
 * The lesson to take after a lesson's prayer (its summary): the course's next one, or null once all are done;
 * undefined while loading or when `enabled` is false.
 */
export function useNextLesson(lang: Lang, enabled: boolean): CourseLesson | null | undefined {
  const content = useCourseContent(lang, enabled)
  const rows = useCourseRows(lang)
  if (!enabled || !content.data || !rows) return undefined
  return nextLesson(content.data.lessons, rows)
}
