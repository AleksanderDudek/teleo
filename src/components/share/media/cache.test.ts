import { afterEach, describe, expect, it, vi } from 'vitest'
import { kitStore, urlFor } from './cache'

afterEach(() => vi.restoreAllMocks())

describe('kitStore (DECISIONS #166)', () => {
  it('finds a kit again by what it shows', () => {
    const store = kitStore('prayer:a')
    expect(kitStore('prayer:a')).toBe(store)
    expect(kitStore('prayer:b')).not.toBe(store)
  })

  it('keeps the last three kits and releases the URLs of a dropped one', () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    const first = kitStore('drop:1')
    const url = urlFor(first, new File(['x'], 'x.png', { type: 'image/png' }))
    kitStore('drop:2')
    kitStore('drop:3')
    kitStore('drop:4')
    expect(revoke).toHaveBeenCalledWith(url)
    expect(kitStore('drop:1')).not.toBe(first)
  })

  it('makes one URL per file', () => {
    const store = kitStore('urls')
    const file = new File(['x'], 'x.png', { type: 'image/png' })
    expect(urlFor(store, file)).toBe(urlFor(store, file))
  })
})
