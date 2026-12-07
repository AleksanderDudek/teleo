import { describe, expect, it } from 'vitest'
import { rememberReturn, takeReturn } from './returnTo'

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const map = new Map<string, string>()
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  }
}

describe('coming back to a shared link after onboarding (DECISIONS #149)', () => {
  it('gives the remembered screen back once', () => {
    const storage = memoryStorage()
    rememberReturn('/p?k=pl.ojcze-nasz', storage)
    expect(takeReturn(storage)).toBe('/p?k=pl.ojcze-nasz')
    expect(takeReturn(storage)).toBeNull()
  })

  it('keeps only the app’s own link screens', () => {
    const storage = memoryStorage()
    for (const path of ['//evil.test/p', 'https://evil.test', '/settings', '/p', 'p?k=a']) {
      rememberReturn(path, storage)
      expect(takeReturn(storage)).toBeNull()
    }
    rememberReturn('/friend?c=abc', storage)
    expect(takeReturn(storage)).toBe('/friend?c=abc')
  })
})
