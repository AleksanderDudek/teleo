import { describe, expect, it } from 'vitest'
import { COURSE_PARTS } from '@/domain/course/parts'
import { COURSE_LESSONS, lessonPrayer, prayerMinutes, readingMinutes } from '@/domain/course/progress'
import { parseReference, passageKeys, referencesIn, unquotedParts, type ScripturePassage } from '@/domain/course/scripture'
import type { CourseBlock, CourseContent, CourseLesson } from '@/domain/course/types'
import { countWords } from '@/domain/text/countWords'
import { loadCourse } from './course'
import scripture from './course/scripture.json'
import { builtinSegments, loadBuiltinTexts } from './index'

const FORMS = ['m', 'f', 'n'] as const
const COURSES: Record<'pl' | 'en', CourseContent> = { pl: await loadCourse('pl'), en: await loadCourse('en') }
const CLOSING = { pl: 'W imię Jezusa, amen.', en: 'In the name of Jesus, amen.' } as const
const MODULES = ['start', 'school', 'heart', 'exchange', 'foundations', 'prayer', 'love', 'identity', 'grace']

const everyLesson = (test: (lesson: CourseLesson, lang: 'pl' | 'en') => string[]) =>
  (['pl', 'en'] as const).flatMap((lang) => COURSES[lang].lessons.flatMap((lesson) => test(lesson, lang).map((problem) => `${lang}.${lesson.id}: ${problem}`)))

/** A reading without its verse blocks: those are Scripture („czemu mnie opuściłeś?”, “This book of the law…”), not the course's words. */
const prose = (lesson: CourseLesson) => lesson.reading.filter((block) => typeof block !== 'object' || !('verse' in block))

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

  it('keeps the parts the achievements count by equal to the content (DECISIONS #165)', () => {
    for (const course of [COURSES.pl, COURSES.en]) {
      expect(COURSE_PARTS.map((part) => part.id)).toEqual(course.modules.map((m) => m.id))
      expect(COURSE_PARTS.map((part) => [part.id, [...part.lessons]])).toEqual(
        course.modules.map((m) => [m.id, course.lessons.filter((l) => l.module === m.id).map((l) => l.id)]),
      )
    }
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
      [lesson.title, lesson.task, lesson.today, JSON.stringify(prose(lesson))].filter((text) => gendered.test(text)).map((text) => `${lesson.id}: ${text.slice(0, 80)}`),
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
    expect(everyLesson((lesson) => (book.test(JSON.stringify(prose(lesson))) ? ['a book reference'] : []))).toEqual([])
  })
})

/** The verses the course quotes and cites, from its translations (built by `npm run course:scripture`). */
const SCRIPTURE: Record<'pl' | 'en', { source: string; verses: Record<string, string> }> = scripture
const REBUILD = 'not in scripture.json — run `npm run course:scripture`'
/** A quotation in the reading followed straight by its reference: „…” (Rz 8,15) / “…” (Romans 8:15). */
const QUOTED = { pl: /„([^”]+)”[,.!?]?\s*\(([^)]+)\)/g, en: /“([^”]+)”[,.!?]?\s*\(([^)]+)\)/g }
const show = (p: ScripturePassage) => `${p.book} ${p.chapter}:${p.verses.join(',')}`

/** Every passage a lesson quotes or cites, in reading order. */
function lessonPassages(lesson: CourseLesson, lang: 'pl' | 'en'): Array<ScripturePassage | string> {
  const out: Array<ScripturePassage | string> = []
  for (const block of lesson.reading) {
    if (typeof block === 'object' && 'verse' in block) out.push(parseReference(block.ref, lang) ?? `unreadable reference "${block.ref}"`)
    else out.push(...referencesIn(typeof block === 'string' ? block : JSON.stringify(block), lang))
  }
  out.push(...referencesIn(`${lesson.task}\n${lesson.today}`, lang))
  return out
}

describe('Scripture in the course (DECISIONS #164)', () => {
  it('quotes every verse word for word from UBG (Polish) and the World English Bible, marking cuts with “…”', () => {
    const problems = everyLesson((lesson, lang) =>
      lesson.reading.flatMap((block) => {
        if (typeof block !== 'object' || !('verse' in block)) return []
        const passage = parseReference(block.ref, lang)
        if (!passage) return [`unreadable reference "${block.ref}"`]
        const source = passageKeys(passage).map((key) => SCRIPTURE[lang].verses[key])
        if (source.some((text) => !text)) return [`${block.ref}: ${REBUILD}`]
        return unquotedParts(block.verse, source.join(' ')).map((part) => `${block.ref} does not say "${part}"`)
      }),
    )
    expect(problems).toEqual([])
  })

  it('quotes Scripture word for word in the reading too, wherever a quotation is followed by its reference', () => {
    const problems = everyLesson((lesson, lang) => {
      const text = [...prose(lesson).map((block) => (typeof block === 'string' ? block : JSON.stringify(block))), lesson.task, lesson.today].join('\n')
      return [...text.matchAll(QUOTED[lang])].flatMap(([, quote = '', ref = '']) => {
        const keys = referencesIn(ref, lang).flatMap(passageKeys)
        const source = keys.map((key) => SCRIPTURE[lang].verses[key] ?? '').join(' ')
        return keys.length === 0 ? [] : unquotedParts(quote, source).map((part) => `(${ref}) does not say "${part}"`)
      })
    })
    expect(problems).toEqual([])
  })

  it('cites the same passages in both languages, numbered as in UBG and the World English Bible', () => {
    const problems = COURSES.pl.lessons.flatMap((lesson, index) => {
      const pl = lessonPassages(lesson, 'pl').map((p) => (typeof p === 'string' ? p : show(p)))
      const en = lessonPassages(COURSES.en.lessons[index]!, 'en').map((p) => (typeof p === 'string' ? p : show(p)))
      return JSON.stringify(pl) === JSON.stringify(en) ? [] : [`${lesson.id}: pl ${pl.join(' ')} | en ${en.join(' ')}`]
    })
    expect(problems).toEqual([])
  })

  it('cites only verses that exist', () => {
    const problems = everyLesson((lesson, lang) =>
      lessonPassages(lesson, lang).flatMap((p) =>
        typeof p === 'string' ? [p] : passageKeys(p).filter((key) => !SCRIPTURE[lang].verses[key]).map((key) => `${key} ${REBUILD}`),
      ),
    )
    expect(problems).toEqual([])
  })
})
