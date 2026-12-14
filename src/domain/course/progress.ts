import type { CourseMetricsLike } from '@/domain/gamification'
import { WORDS_PER_MINUTE } from '@/domain/reading/pace'
import { countWords } from '@/domain/text/countWords'
import type { GrammaticalForm, Lang } from '@/domain/types'
import { COURSE_PARTS, type CoursePartId } from './parts'
import type { CourseBlock, CourseContent, CourseLesson, CourseModule } from './types'

/*
 * Where someone stands in the course (DECISIONS #163). Pure module: the finished lessons come from `courseLessons`.
 */

/** A finished lesson: its prayer was gone through once, every sentence said or skipped. */
export interface LessonDone {
  lessonId: string
  completedAt: number
}

/**
 * The lesson to take next: the first one not done after the lesson finished last (the course is walked in order,
 * and coming back to it should not need remembering where); past the end, or before any, the first not done; null
 * once every lesson is done. Like the parts of a set (DECISIONS #144).
 */
export function nextLesson<T extends { id: string }>(lessons: readonly T[], done: readonly LessonDone[]): T | null {
  const finished = new Set(done.map((row) => row.lessonId))
  const last = done.reduce<LessonDone | undefined>((latest, row) => (!latest || row.completedAt > latest.completedAt ? row : latest), undefined)
  const from = last ? lessons.findIndex((lesson) => lesson.id === last.lessonId) + 1 : 0
  return lessons.slice(from).find((lesson) => !finished.has(lesson.id)) ?? lessons.find((lesson) => !finished.has(lesson.id)) ?? null
}

export interface LessonEntry {
  lesson: CourseLesson
  /** 1-based place in the whole course. */
  number: number
  done: boolean
}

export interface ModuleProgress {
  module: CourseModule
  /** 1-based place among the modules. */
  number: number
  lessons: LessonEntry[]
  done: number
}

export interface CourseSummary {
  done: number
  total: number
  /** The lesson to take next and its number; absent once the course is done. */
  next?: LessonEntry
  modules: ModuleProgress[]
}

export function courseSummary(content: CourseContent, done: readonly LessonDone[]): CourseSummary {
  const finished = new Set(done.map((row) => row.lessonId))
  const entries: LessonEntry[] = content.lessons.map((lesson, index) => ({ lesson, number: index + 1, done: finished.has(lesson.id) }))
  const next = nextLesson(content.lessons, done)
  const modules = content.modules.map((module, index) => {
    const lessons = entries.filter((entry) => entry.lesson.module === module.id)
    return { module, number: index + 1, lessons, done: lessons.filter((entry) => entry.done).length }
  })
  return {
    done: entries.filter((entry) => entry.done).length,
    total: entries.length,
    next: next ? entries.find((entry) => entry.lesson.id === next.id) : undefined,
    modules,
  }
}

export interface LessonPlace {
  lesson: CourseLesson
  number: number
  total: number
  module: CourseModule | undefined
  previous?: CourseLesson
  next?: CourseLesson
}

/** A lesson with its number, its module and the lessons around it; undefined for an unknown id. */
export function lessonPlace(content: CourseContent, id: string): LessonPlace | undefined {
  const at = content.lessons.findIndex((lesson) => lesson.id === id)
  const lesson = content.lessons[at]
  if (!lesson) return undefined
  return {
    lesson,
    number: at + 1,
    total: content.lessons.length,
    module: content.modules.find((module) => module.id === lesson.module),
    previous: content.lessons[at - 1],
    next: content.lessons[at + 1],
  }
}

/** The sentences of a lesson's prayer in the speaker's grammatical form. */
export function lessonPrayer(lesson: CourseLesson, form: GrammaticalForm): string[] {
  return lesson.prayer.map((sentence) => (typeof sentence === 'string' ? sentence : sentence[form]))
}

function blockText(block: CourseBlock): string {
  if (typeof block === 'string') return block
  if ('heading' in block) return block.heading
  if ('verse' in block) return block.verse
  if ('list' in block) return block.list.join(' ')
  if ('swap' in block) return block.swap.join(' ')
  if ('need' in block) return block.need
  return block.check
}

/** Words of a lesson's reading (headings, verses and lists included; references not). */
export function readingWords(lesson: CourseLesson): number {
  return lesson.reading.reduce((sum, block) => sum + countWords(blockText(block).replace(/\*/g, '')), 0)
}

/** A calm silent pace for a reading that asks for thought: slower than skimming, faster than speech. */
export const SILENT_WORDS_PER_MINUTE: Readonly<Record<Lang, number>> = { en: 200, pl: 160 }

/** Whole minutes, at least one: what a lesson asks of the reader's time. */
const minutes = (words: number, perMinute: number) => Math.max(1, Math.round(words / perMinute))

export function readingMinutes(lesson: CourseLesson, lang: Lang): number {
  return minutes(readingWords(lesson), SILENT_WORDS_PER_MINUTE[lang])
}

/** At the reading-aloud pace the app uses for every estimate (DECISIONS #76). */
export function prayerMinutes(lesson: CourseLesson, lang: Lang): number {
  return minutes(countWords(lessonPrayer(lesson, 'n').join(' ')), WORDS_PER_MINUTE[lang])
}

/**
 * How many lessons the course has, in both languages (`course.test.ts` holds the content to it). Kept here so the
 * achievements can tell a finished course without loading the lazy content chunk.
 */
export const COURSE_LESSONS = 85

/**
 * The course achievements' metrics: lessons finished in any language (the ids are shared), the whole course, and the
 * lessons done in each part that has any (DECISIONS #165).
 */
export function courseMetrics(rows: ReadonlyArray<Pick<LessonDone, 'lessonId'>>): CourseMetricsLike {
  const done = new Set(rows.map((row) => row.lessonId))
  const lessons = done.size
  const parts: Partial<Record<CoursePartId, number>> = {}
  for (const part of COURSE_PARTS) {
    const count = part.lessons.filter((lesson) => done.has(lesson)).length
    if (count > 0) parts[part.id] = count
  }
  return { lessons, whole: lessons >= COURSE_LESSONS ? 1 : 0, parts }
}
