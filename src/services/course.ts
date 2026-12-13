import { joinSegments } from '@/content'
import { db } from '@/db/schema'
import type { SessionRun, TextItem } from '@/db/types'
import { lessonPrayer } from '@/domain/course/progress'
import type { CourseLesson } from '@/domain/course/types'
import type { GrammaticalForm, Lang } from '@/domain/types'
import { readSettings } from './settings'
import { startRun } from './sessions'
import { newSegment, replaceSegments } from './texts'

/** The id of a lesson's prayer text: one per language. */
export const lessonTextId = (lang: Lang, lessonId: string) => `course:${lang}.${lessonId}`

export interface LessonPrayerInput {
  lang: Lang
  lesson: CourseLesson
  /** 1-based place in the course, and how many lessons it has. */
  number: number
  of: number
  /** Shown in the player, the summary and the history, e.g. "Lesson 1 · The Sinner's Prayer" (localised by the caller). */
  title: string
}

/**
 * Writes a lesson's prayer as a hidden text (`source: 'course'`, DECISIONS #163) in the speaker's grammatical form.
 * Written once and brought up to date on later starts — a corrected sentence or another grammatical form replaces
 * only the sentences that changed, so the others keep their history (`replaceSegments`).
 */
export async function writeLessonPrayer(input: LessonPrayerInput, form: GrammaticalForm, now = Date.now()): Promise<TextItem> {
  const { lang, lesson, number, of, title } = input
  const id = lessonTextId(lang, lesson.id)
  const sentences = lessonPrayer(lesson, form)
  const body = joinSegments(sentences, 'sentence')
  const course = { lesson: lesson.id, number, of }
  return db.transaction('rw', [db.texts, db.segments, db.attempts, db.sessionRuns], async () => {
    const existing = await db.texts.get(id)
    if (existing) {
      const unchanged = existing.body === body && existing.title === title && existing.course?.number === number && existing.course.of === of
      if (unchanged) return existing
      const updated: TextItem = { ...existing, title, body, course, updatedAt: now }
      if (existing.body !== body) await replaceSegments(id, sentences)
      await db.texts.put(updated)
      return updated
    }
    const text: TextItem = {
      id,
      title,
      type: 'prayer',
      lang,
      body,
      source: 'course',
      tags: [],
      archived: false,
      splitMode: 'sentence',
      createdAt: now,
      updatedAt: now,
      course,
    }
    await db.texts.add(text)
    await db.segments.bulkAdd(sentences.map((content, order) => newSegment(id, order, content)))
    return text
  })
}

/** Starts a lesson's prayer as an ordinary run: the matcher, XP, streaks, goal and the review all apply. */
export async function startLessonPrayer(input: LessonPrayerInput, now = Date.now()): Promise<SessionRun> {
  const { app } = await readSettings()
  const text = await writeLessonPrayer(input, app.grammaticalForm, now)
  return startRun({ kind: 'text', textId: text.id }, now)
}
