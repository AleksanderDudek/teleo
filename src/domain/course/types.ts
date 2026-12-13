import type { GrammaticalForm, Lang } from '@/domain/types'

/*
 * The course *Biblical Truths of God* (DECISIONS #163): lessons of a short reading and a prayer said aloud.
 * Pure types; the content lives in `src/content/course/{en,pl}.json`.
 */

/** A spoken sentence of a lesson's prayer: one string, or m/f/n forms where it shows the speaker's gender (Polish). */
export type CourseSentence = string | Record<GrammaticalForm, string>

/**
 * A block of a lesson's reading. A plain string is a paragraph with `**bold**` and `*italic*` (see `inlineMarks`).
 * Never spoken, so references and numbers are fine.
 */
export type CourseBlock =
  | string
  | { heading: string }
  | { verse: string; ref: string }
  | { list: string[]; ordered?: boolean }
  /** What Christ took and what the believer received (the exchanges at the cross). */
  | { swap: [string, string] }
  /** "Check it in Scripture": passages to read before making up one's mind. */
  | { check: string }
  /** A need and the lessons that answer it, by id: links to come back to (the last lesson, *What next*). */
  | { need: string; lessons: string[] }

export interface CourseLesson {
  /** Stable and the same in both languages: progress is kept under it, so lessons can move without losing it. */
  id: string
  module: string
  title: string
  /** The prayer's own name, when it has one (*The Sinner's Prayer*); otherwise the lesson's title names it. */
  prayerTitle?: string
  reading: CourseBlock[]
  /** How to say this prayer, or what it practises. */
  task: string
  /** One small thing to do today. */
  today: string
  prayer: CourseSentence[]
}

export interface CourseModule {
  id: string
  title: string
  lead: string
}

export interface CourseContent {
  lang: Lang
  title: string
  modules: CourseModule[]
  lessons: CourseLesson[]
}
