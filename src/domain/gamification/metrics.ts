import { BIBLE_BOOKS, BIBLE_GROUPS, BIBLE_SECTIONS, type BibleGroupId, type BookCode } from '@/domain/bible/books'
import { COURSE_PART_IDS, type CoursePartId } from '@/domain/course/parts'
import type { DayKey, Lang } from '@/domain/types'
import type { DayMarks } from './streaks'
import { computeStreak, weeklyRhythmBest } from './streaks'
import { isoWeekday } from '@/domain/time/dayKey'

/** Values measured by global achievement rules (spec §9.6), apart from the keyed ones below. */
export const BASE_GLOBAL_METRICS = [
  'bestStreak',
  'weeklyRhythmBest',
  'goalDays',
  'dailyMax',
  'totalSegments',
  'sessionsCompleted',
  'perfectSessions',
  'fullSessions',
  'morningDays',
  'eveningDays',
  'ownTexts',
  'bilingualDays',
  'comebacks',
  'level',
  'goldenDays',
  'bibleReadings',
  'bibleBooks',
  'bibleOldTestament',
  'bibleNewTestament',
  'bibleWhole',
  'goalStreakBest',
  'activeDays',
  'fullMonths',
  'activeSundays',
  'morningAndEveningDays',
  'dailySessionsMax',
  'totalRepetitions',
  'frozenDays',
  'courseLessons',
  'courseWhole',
  'novenaDays',
  'novenasFinished',
] as const

/** Share of one book read, in whole percent (DECISIONS #165). */
export type BibleBookMetric = `bibleBook.${BookCode}`
/** Books finished in one division of the canon. */
export type BibleGroupMetric = `bibleGroup.${BibleGroupId}`
/** Lessons done in one part of the course. */
export type CoursePartMetric = `coursePart.${CoursePartId}`

export type GlobalMetric = (typeof BASE_GLOBAL_METRICS)[number] | BibleBookMetric | BibleGroupMetric | CoursePartMetric

export const bibleBookMetric = (book: BookCode): BibleBookMetric => `bibleBook.${book}`
export const bibleGroupMetric = (group: BibleGroupId): BibleGroupMetric => `bibleGroup.${group}`
export const coursePartMetric = (part: CoursePartId): CoursePartMetric => `coursePart.${part}`

/** Every global metric: the base ones, then one per book, per division of the canon and per part of the course. */
export const GLOBAL_METRICS: readonly GlobalMetric[] = [
  ...BASE_GLOBAL_METRICS,
  ...BIBLE_BOOKS.map(bibleBookMetric),
  ...BIBLE_GROUPS.map(bibleGroupMetric),
  ...COURSE_PART_IDS.map(coursePartMetric),
]

/** Values measured by per-text achievement rules (spec §9.5). */
export const TEXT_METRICS = [
  'textRepetitions',
  'textBestDayStreak',
  'textFlawless',
  'textMemoryRuns',
  'textBestDayRepetitions',
] as const
export type TextMetric = (typeof TEXT_METRICS)[number]

const globalMetrics: ReadonlySet<string> = new Set(GLOBAL_METRICS)
const textMetrics: ReadonlySet<string> = new Set(TEXT_METRICS)

export function isGlobalMetric(value: unknown): value is GlobalMetric {
  return typeof value === 'string' && globalMetrics.has(value)
}

export function isTextMetric(value: unknown): value is TextMetric {
  return typeof value === 'string' && textMetrics.has(value)
}

/** One-sentence texts need this many first-try accepts in a row for `text.perfect`. */
export const FLAWLESS_FIRST_TRY_RUN = 10

/** The fields of a `DailyStats` row that achievements read. */
export interface DailyStatsLike {
  dayKey: DayKey
  segmentsAccepted: number
  sessionsCompleted: number
  goalReached: boolean
  frozen: boolean
  langs: readonly Lang[]
  morning: boolean
  evening: boolean
  /** Estimated reading time; missing on rows written before it was tracked. */
  readingMs?: number
}

/** Bible challenge progress (see `bibleProgress` in `@/domain/bible`); 0/1 flags for testaments. */
export interface BibleMetricsLike {
  readings: number
  books: number
  oldTestament: number
  newTestament: number
  whole: number
  /** Share of each started book read, in whole percent; 100 = finished (DECISIONS #165). */
  bookPercent?: Readonly<Partial<Record<BookCode, number>>>
}

/** Course progress (see `courseMetrics` in `@/domain/course/progress`, DECISIONS #163); `whole` is a 0/1 flag. */
export interface CourseMetricsLike {
  lessons: number
  whole: number
  /** Lessons done in each part that has any (DECISIONS #165). */
  parts?: Readonly<Partial<Record<CoursePartId, number>>>
}

/** A day on which the whole golden quarter-hour was read. */
export const GOLDEN_DAY_MS = 15 * 60_000

/** Counters of the `game` settings row that cannot be derived from daily stats. */
export interface GameCountersLike {
  perfectSessions: number
  fullSessions: number
  comebacks: number
}

/** The fields of a `TextStats` row that achievements read. */
export interface TextStatsLike {
  repetitions: number
  bestDayStreak: number
  perfectRuns: number
  bestConsecutiveFirstTry: number
  memoryRuns: number
  /** Most full repetitions in one day; missing on rows written before it was tracked. */
  bestDayRepetitions?: number
}

/** Streak view of the daily history: active = at least one accepted segment. */
export function dayMarksFrom(daily: readonly DailyStatsLike[]): DayMarks {
  return new Map(
    daily.map((day) => [day.dayKey, { active: day.segmentsAccepted > 0, frozen: day.frozen }]),
  )
}

const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()

/** Calendar months in which every day was active (a frozen day keeps a streak, not a full month). */
function fullMonths(daily: readonly DailyStatsLike[]): number {
  const activeByMonth = new Map<string, number>()
  for (const day of daily) {
    if (day.segmentsAccepted === 0) continue
    const month = day.dayKey.slice(0, 7)
    activeByMonth.set(month, (activeByMonth.get(month) ?? 0) + 1)
  }
  let full = 0
  for (const [month, active] of activeByMonth) {
    const [year, monthNumber] = month.split('-').map(Number)
    if (active === daysInMonth(year!, monthNumber!)) full++
  }
  return full
}

export function buildGlobalMetrics(input: {
  daily: readonly DailyStatsLike[]
  game: GameCountersLike
  ownTexts: number
  level: number
  today: DayKey
  bible?: BibleMetricsLike
  course?: CourseMetricsLike
  /** Days of novenas prayed and novenas finished (DECISIONS #182). */
  novenas?: { days: number; finished: number }
  /** Sum of every text's full repetitions (`reps.total.*`). */
  totalRepetitions?: number
}): Record<GlobalMetric, number> {
  const { daily, game, ownTexts, level, today, bible, course, novenas, totalRepetitions } = input
  const marks = dayMarksFrom(daily)
  const bookPercent = (book: BookCode) => bible?.bookPercent?.[book] ?? 0
  const keyed: Array<[GlobalMetric, number]> = [
    ...BIBLE_BOOKS.map((book): [GlobalMetric, number] => [bibleBookMetric(book), bookPercent(book)]),
    ...BIBLE_GROUPS.map((group): [GlobalMetric, number] => {
      const books = BIBLE_SECTIONS.find((section) => section.id === group)!.books as readonly BookCode[]
      return [bibleGroupMetric(group), books.filter((book) => bookPercent(book) >= 100).length]
    }),
    ...COURSE_PART_IDS.map((part): [GlobalMetric, number] => [coursePartMetric(part), course?.parts?.[part] ?? 0]),
  ]
  const count = (test: (day: DailyStatsLike) => boolean) => daily.filter(test).length
  const sum = (value: (day: DailyStatsLike) => number) =>
    daily.reduce((total, day) => total + value(day), 0)
  return {
    bestStreak: computeStreak(marks, today).best,
    weeklyRhythmBest: weeklyRhythmBest(marks),
    goalDays: count((day) => day.goalReached),
    dailyMax: daily.reduce((max, day) => Math.max(max, day.segmentsAccepted), 0),
    totalSegments: sum((day) => day.segmentsAccepted),
    sessionsCompleted: sum((day) => day.sessionsCompleted),
    perfectSessions: game.perfectSessions,
    fullSessions: game.fullSessions,
    morningDays: count((day) => day.morning),
    eveningDays: count((day) => day.evening),
    ownTexts,
    bilingualDays: count((day) => day.langs.includes('pl') && day.langs.includes('en')),
    comebacks: game.comebacks,
    level,
    goldenDays: count((day) => (day.readingMs ?? 0) >= GOLDEN_DAY_MS),
    bibleReadings: bible?.readings ?? 0,
    bibleBooks: bible?.books ?? 0,
    bibleOldTestament: bible?.oldTestament ?? 0,
    bibleNewTestament: bible?.newTestament ?? 0,
    bibleWhole: bible?.whole ?? 0,
    // The goal streak: days with the goal met, bridged by frozen days like the activity streak.
    goalStreakBest: computeStreak(new Map(daily.map((day) => [day.dayKey, { active: day.goalReached, frozen: day.frozen }])), today).best,
    activeDays: count((day) => day.segmentsAccepted > 0),
    fullMonths: fullMonths(daily),
    activeSundays: count((day) => day.segmentsAccepted > 0 && isoWeekday(day.dayKey) === 7),
    morningAndEveningDays: count((day) => day.morning && day.evening),
    dailySessionsMax: daily.reduce((max, day) => Math.max(max, day.sessionsCompleted), 0),
    totalRepetitions: totalRepetitions ?? 0,
    frozenDays: count((day) => day.frozen),
    courseLessons: course?.lessons ?? 0,
    courseWhole: course?.whole ?? 0,
    novenaDays: novenas?.days ?? 0,
    novenasFinished: novenas?.finished ?? 0,
    ...(Object.fromEntries(keyed) as Record<BibleBookMetric | BibleGroupMetric | CoursePartMetric, number>),
  }
}

/** `segmentCount` = active segments of the text; it decides how `text.perfect` is earned. */
export function buildTextMetrics(
  stats: TextStatsLike,
  segmentCount: number,
): Record<TextMetric, number> {
  const flawless =
    segmentCount <= 1
      ? stats.bestConsecutiveFirstTry >= FLAWLESS_FIRST_TRY_RUN
      : stats.perfectRuns >= 1
  return {
    textRepetitions: stats.repetitions,
    textBestDayStreak: stats.bestDayStreak,
    textFlawless: flawless ? 1 : 0,
    textMemoryRuns: stats.memoryRuns,
    textBestDayRepetitions: stats.bestDayRepetitions ?? 0,
  }
}
