import { describe, expect, it } from 'vitest'
import { tabOf } from './tabs'

describe('tabOf', () => {
  it('lights the tab of a section and of its sub-screens', () => {
    expect(tabOf('/')).toBe('today')
    expect(tabOf('/library')).toBe('library')
    expect(tabOf('/library/abc/edit')).toBe('library')
    expect(tabOf('/sessions/new')).toBe('sessions')
    expect(tabOf('/settings/mic-test')).toBe('settings')
  })

  it('puts the Bible and the course under the library', () => {
    expect(tabOf('/bible')).toBe('library')
    expect(tabOf('/bible/pbg/GEN')).toBe('library')
    expect(tabOf('/course')).toBe('library')
    expect(tabOf('/novenas/st-jude')).toBe('library')
    expect(tabOf('/experiments')).toBe('library')
    expect(tabOf('/experiments/abc')).toBe('library')
    expect(tabOf('/dreams')).toBe('library')
    expect(tabOf('/dreams/abc/edit')).toBe('library')
    expect(tabOf('/course/new-birth')).toBe('library')
  })

  it('keeps the session history under progress', () => {
    expect(tabOf('/progress/history')).toBe('progress')
  })

  it('puts the daily tasks under sessions', () => {
    expect(tabOf('/tasks')).toBe('sessions')
    expect(tabOf('/tasks/new')).toBe('sessions')
  })

  it('does not match a mere prefix or an unknown screen', () => {
    expect(tabOf('/libraryx')).toBeNull()
    expect(tabOf('/friend')).toBeNull()
  })
})
