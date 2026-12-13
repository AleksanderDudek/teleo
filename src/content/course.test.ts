import { describe, expect, it } from 'vitest'
import { COURSE_LESSONS, lessonPrayer, prayerMinutes, readingMinutes } from '@/domain/course/progress'
import type { CourseBlock, CourseContent, CourseLesson } from '@/domain/course/types'
import { countWords } from '@/domain/text/countWords'
import { loadCourse } from './course'
import { builtinSegments, loadBuiltinTexts } from './index'

const FORMS = ['m', 'f', 'n'] as const
const COURSES: Record<'pl' | 'en', CourseContent> = { pl: await loadCourse('pl'), en: await loadCourse('en') }
const CLOSING = { pl: 'W imię Jezusa, amen.', en: 'In the name of Jesus, amen.' } as const
const MODULES = ['start', 'school', 'heart', 'exchange', 'foundations', 'prayer', 'love', 'identity', 'grace']

const everyLesson = (test: (lesson: CourseLesson, lang: 'pl' | 'en') => string[]) =>
  (['pl', 'en'] as const).flatMap((lang) => COURSES[lang].lessons.flatMap((lesson) => test(lesson, lang).map((problem) => `${lang}.${lesson.id}: ${problem}`)))

const IDS: ReadonlySet<string> = new Set(COURSES.pl.lessons.map((lesson) => lesson.id))

function blockProblems(block: CourseBlock): string[] {
  if (typeof block === 'string') return block.trim() ? [] : ['empty paragraph']
  if ('heading' in block) return block.heading.trim() ? [] : ['empty heading']
  if ('verse' in block) return block.verse.trim() && block.ref.trim() ? [] : ['verse without text or reference']
  if ('list' in block) return block.list.length > 0 && block.list.every((item) => item.trim()) ? [] : ['empty list']
  if ('swap' in block) return block.swap.length === 2 && block.swap.every((side) => side.trim()) ? [] : ['swap needs two sides']
  if ('check' in block) return block.check.trim() ? [] : ['empty check']
  if ('need' in block) return block.need.trim() && block.lessons.length > 0 && block.lessons.every((id) => IDS.has(id)) ? [] : ['need without known lessons']
  return ['unknown block']
}

describe('the course Biblical Truths of God (DECISIONS #163)', () => {
  it('has the same lessons, in the same order and parts, in both languages', () => {
    const { pl, en } = COURSES
    expect(pl.lang).toBe('pl')
    expect(en.lang).toBe('en')
    expect(pl.lessons).toHaveLength(COURSE_LESSONS)
    expect(en.lessons.map((l) => [l.id, l.module, Boolean(l.prayerTitle), l.prayer.length])).toEqual(
      pl.lessons.map((l) => [l.id, l.module, Boolean(l.prayerTitle), l.prayer.length]),
    )
    expect(pl.modules.map((m) => m.id)).toEqual(MODULES)
    expect(en.modules.map((m) => m.id)).toEqual(MODULES)
    expect(new Set(pl.lessons.map((l) => l.id)).size).toBe(COURSE_LESSONS)
  })

  it('walks the parts in order and starts with the new birth and the sinner’s prayer', () => {
    const order = COURSES.pl.lessons.map((l) => MODULES.indexOf(l.module))
    expect(order.every((at, i) => at >= 0 && (i === 0 || at >= order[i - 1]!))).toBe(true)
    expect(COURSES.pl.lessons[0]?.id).toBe('new-birth')
  })

  it('says the library’s sinner’s prayer word for word in the first lesson', async () => {
    const library = await loadBuiltinTexts()
    for (const lang of ['pl', 'en'] as const) {
      const def = library.find((d) => d.key === `${lang}.sinners-prayer`)
      if (!def) throw new Error(`${lang}.sinners-prayer is missing from the library`)
      const lesson = COURSES[lang].lessons[0]!
      for (const form of FORMS) expect(lessonPrayer(lesson, form)).toEqual(builtinSegments(def, form))
    }
  })

  it('keeps every lesson whole: ids, titles, readings, a task and a step for today', () => {
    const problems = everyLesson((lesson) => [
      ...(/^[a-z]+(-[a-z]+)*$/.test(lesson.id) ? [] : ['id']),
      ...(lesson.title.trim() ? [] : ['title']),
      ...(lesson.prayerTitle === undefined || lesson.prayerTitle.trim() ? [] : ['prayer title']),
      ...(lesson.task.trim() && lesson.today.trim() ? [] : ['task or today']),
      ...(lesson.reading.length > 0 ? [] : ['no reading']),
      ...lesson.reading.flatMap(blockProblems),
    ])
    expect(problems).toEqual([])
  })

  it('fits a lesson in a few minutes: a short reading, then a short prayer', () => {
    const problems = everyLesson((lesson, lang) => {
      const read = readingMinutes(lesson, lang)
      const pray = prayerMinutes(lesson, lang)
      return read >= 1 && read <= 4 && pray >= 1 && pray <= 4 ? [] : [`reading ${read} min, prayer ${pray} min`]
    })
    expect(problems).toEqual([])
  })

  it('keeps prayer sentences speakable: 3–40 words, no digits, no brackets or quotes (spec §7.2)', () => {
    const problems = everyLesson((lesson) =>
      FORMS.flatMap((form) =>
        lessonPrayer(lesson, form).flatMap((sentence) => {
          const words = countWords(sentence)
          return words < 3 || words > 40 || /[\d[\]()„”"*]/.test(sentence) ? [sentence] : []
        }),
      ),
    )
    expect(problems).toEqual([])
  })

  it('prays every prayer in the name of Jesus, closing it the same way', () => {
    const problems = everyLesson((lesson, lang) => {
      const last = lesson.prayer.at(-1)
      return last === CLOSING[lang] ? [] : [`closes with ${JSON.stringify(last)}`]
    })
    expect(problems).toEqual([])
  })

  it('gives gendered forms only in Polish, and only where they differ', () => {
    const problems = everyLesson((lesson, lang) =>
      lesson.prayer.flatMap((sentence) => {
        if (typeof sentence === 'string') return []
        if (lang !== 'pl') return ['forms in English']
        return new Set(FORMS.map((form) => sentence[form])).size > 1 ? [] : [`same forms: ${sentence.n}`]
      }),
    )
    expect(problems).toEqual([])
  })

  it('speaks to the reader without a gender in what everyone reads (Polish)', () => {
    const gendered = /\p{L}+(łeś|łaś|łbyś|łabyś)(?!\p{L})/u
    const problems = COURSES.pl.lessons.flatMap((lesson) =>
      [lesson.title, lesson.task, lesson.today, JSON.stringify(lesson.reading)].filter((text) => gendered.test(text)).map((text) => `${lesson.id}: ${text.slice(0, 80)}`),
    )
    expect(problems).toEqual([])
  })

  it('repeats no prayer sentence from another lesson (the closing aside)', () => {
    for (const lang of ['pl', 'en'] as const) {
      const seen = new Map<string, string>()
      const problems: string[] = []
      for (const lesson of COURSES[lang].lessons) {
        for (const sentence of lessonPrayer(lesson, 'n')) {
          if (sentence === CLOSING[lang]) continue
          const other = seen.get(sentence)
          if (other && other !== lesson.id) problems.push(`${lang}: ${lesson.id} and ${other}: ${sentence}`)
          seen.set(sentence, lesson.id)
        }
      }
      expect(problems).toEqual([])
    }
  })

  it('names no preacher, author or teaching series (DECISIONS #134)', () => {
    const named = /lovy|ceroń|olukoya|wigglesworth|hagin|copeland|bonnke|lewis|chapman|hipokrates|hippocrates|galen/i
    expect(everyLesson((lesson) => (named.test(JSON.stringify(lesson)) ? ['a name'] : []))).toEqual([])
  })

  it('points to no chapter or part of the book the course was drawn from', () => {
    const book = /rozdzia\w*\s+\d+|rozdz\.\s*\d+|chapters?\s+\d+|tej książ\w*|ta książka|this book/i
    expect(everyLesson((lesson) => (book.test(JSON.stringify(lesson.reading)) ? ['a book reference'] : []))).toEqual([])
  })
})
