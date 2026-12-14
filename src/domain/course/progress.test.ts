import { describe, expect, it } from 'vitest'
import { COURSE_LESSONS, courseMetrics, courseSummary, lessonPlace, lessonPrayer, nextLesson, prayerMinutes, readingMinutes, readingWords } from './progress'
import type { CourseContent, CourseLesson } from './types'

const lesson = (id: string, module = 'a', extra: Partial<CourseLesson> = {}): CourseLesson => ({
  id,
  module,
  title: id.toUpperCase(),
  reading: ['One two three.'],
  task: 'Say it.',
  today: 'Do it.',
  prayer: ['Father, thank you.', 'In the name of Jesus, amen.'],
  ...extra,
})

const content: CourseContent = {
  lang: 'en',
  title: 'Course',
  modules: [
    { id: 'a', title: 'A', lead: 'First' },
    { id: 'b', title: 'B', lead: 'Second' },
  ],
  lessons: [lesson('one'), lesson('two'), lesson('three', 'b'), lesson('four', 'b')],
}

const done = (lessonId: string, completedAt: number) => ({ lessonId, completedAt })

describe('nextLesson', () => {
  it('starts at the first lesson', () => {
    expect(nextLesson(content.lessons, [])?.id).toBe('one')
  })

  it('follows the lesson finished last, not the first one left behind', () => {
    expect(nextLesson(content.lessons, [done('one', 1), done('three', 2)])?.id).toBe('four')
  })

  it('goes back to a lesson left behind after the end', () => {
    expect(nextLesson(content.lessons, [done('one', 1), done('three', 2), done('four', 3)])?.id).toBe('two')
  })

  it('skips lessons already done after the last one', () => {
    expect(nextLesson(content.lessons, [done('three', 1), done('one', 2)])?.id).toBe('two')
    expect(nextLesson(content.lessons, [done('two', 5), done('three', 1), done('one', 2)])?.id).toBe('four')
  })

  it('is null once every lesson is done, and ignores lessons the course no longer has', () => {
    expect(nextLesson(content.lessons, ['one', 'two', 'three', 'four'].map((id, i) => done(id, i)))).toBeNull()
    expect(nextLesson(content.lessons, [done('gone', 9)])?.id).toBe('one')
  })
})

describe('courseSummary', () => {
  it('counts lessons and modules and numbers them through the course', () => {
    const summary = courseSummary(content, [done('one', 1), done('three', 2)])
    expect(summary.done).toBe(2)
    expect(summary.total).toBe(4)
    expect(summary.next).toMatchObject({ number: 4, done: false })
    expect(summary.next?.lesson.id).toBe('four')
    expect(summary.modules.map((m) => [m.module.id, m.number, m.done, m.lessons.map((l) => l.number)])).toEqual([
      ['a', 1, 1, [1, 2]],
      ['b', 2, 1, [3, 4]],
    ])
  })

  it('has no next lesson when the course is done', () => {
    const all = content.lessons.map((l, i) => done(l.id, i))
    expect(courseSummary(content, all).next).toBeUndefined()
  })
})

describe('lessonPlace', () => {
  it('gives the number, module and neighbours', () => {
    const place = lessonPlace(content, 'three')
    expect(place?.number).toBe(3)
    expect(place?.total).toBe(4)
    expect(place?.module?.id).toBe('b')
    expect(place?.previous?.id).toBe('two')
    expect(place?.next?.id).toBe('four')
    expect(lessonPlace(content, 'one')?.previous).toBeUndefined()
    expect(lessonPlace(content, 'four')?.next).toBeUndefined()
    expect(lessonPlace(content, 'nope')).toBeUndefined()
  })
})

describe('lesson sizes', () => {
  const gendered = lesson('g', 'a', {
    reading: ['**Bold** words and *italic* ones.', { heading: 'A heading' }, { verse: 'Quoted verse here', ref: 'John 3:3' }, { list: ['one', 'two'] }, { swap: ['old', 'new'] }, { check: 'Read it.' }],
    prayer: [{ m: 'Zgrzeszyłem przed Tobą.', f: 'Zgrzeszyłam przed Tobą.', n: 'Mój grzech jest przed Tobą.' }, 'W imię Jezusa, amen.'],
  })

  it('reads the prayer in the chosen grammatical form', () => {
    expect(lessonPrayer(gendered, 'f')).toEqual(['Zgrzeszyłam przed Tobą.', 'W imię Jezusa, amen.'])
    expect(lessonPrayer(gendered, 'n')[0]).toBe('Mój grzech jest przed Tobą.')
  })

  it('counts the words of every block but not the references', () => {
    expect(readingWords(gendered)).toBe(5 + 2 + 3 + 2 + 2 + 2)
  })

  it('estimates at least a minute for each half', () => {
    expect(readingMinutes(gendered, 'pl')).toBe(1)
    expect(prayerMinutes(gendered, 'pl')).toBe(1)
    const long = lesson('l', 'a', { reading: [Array.from({ length: 400 }, () => 'słowo').join(' ')], prayer: [Array.from({ length: 330 }, () => 'słowo').join(' ')] })
    expect(readingMinutes(long, 'pl')).toBe(3)
    expect(readingMinutes(long, 'en')).toBe(2)
    expect(prayerMinutes(long, 'pl')).toBe(3)
  })
})

describe('courseMetrics', () => {
  it('counts each lesson once, whichever language it was prayed in', () => {
    expect(courseMetrics([{ lessonId: 'a' }, { lessonId: 'b' }, { lessonId: 'a' }])).toMatchObject({ lessons: 2, whole: 0 })
  })

  it('marks the whole course once every lesson is done', () => {
    const rows = Array.from({ length: COURSE_LESSONS }, (_, index) => ({ lessonId: `lesson-${index}` }))
    expect(courseMetrics(rows)).toMatchObject({ lessons: COURSE_LESSONS, whole: 1 })
    expect(courseMetrics(rows.slice(1)).whole).toBe(0)
  })

  it('counts the lessons done in each part, once across languages (DECISIONS #165)', () => {
    const rows = [{ lessonId: 'new-birth' }, { lessonId: 'the-way' }, { lessonId: 'the-way' }, { lessonId: 'prayer-word' }, { lessonId: 'gone' }]
    expect(courseMetrics(rows).parts).toEqual({ start: 2, school: 1 })
  })
})
