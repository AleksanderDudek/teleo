import { describe, expect, it } from 'vitest'
import { copiesToDelete, KEEP_MONTHS, KEEP_RECENT, type CloudCopy } from './retention'

const at = (iso: string): CloudCopy => ({ id: iso, createdAt: Date.parse(iso), size: 1 })
const ids = (copies: CloudCopy[]) => copies.map((copy) => copy.id)

describe('copiesToDelete', () => {
  it('keeps everything while there are few copies', () => {
    expect(copiesToDelete([])).toEqual([])
    expect(copiesToDelete(Array.from({ length: KEEP_RECENT }, (_, i) => at(`2026-12-0${i + 1}`)))).toEqual([])
  })

  it('keeps the newest five and the newest of each older month, in any input order', () => {
    const copies = ['2026-12-01', '2026-12-09', '2026-11-30', '2026-12-08', '2026-11-02', '2026-12-07', '2026-12-06', '2026-12-05', '2026-12-02'].map(at)
    expect(ids(copiesToDelete(copies))).toEqual(['2026-12-01', '2026-11-02'])
  })

  it('does not let a wiped phone push the good copies out', () => {
    const good = at('2026-11-20')
    const empty = Array.from({ length: 28 }, (_, i) => at(`2026-12-${String(i + 1).padStart(2, '0')}`))
    expect(copiesToDelete([good, ...empty])).not.toContainEqual(good)
  })

  it('lets go of months beyond the limit', () => {
    const recent = Array.from({ length: KEEP_RECENT }, (_, i) => at(`2027-01-0${i + 1}`))
    const months = Array.from({ length: KEEP_MONTHS + 2 }, (_, i) => at(`2026-0${i + 1}-10`))
    expect(ids(copiesToDelete([...recent, ...months]))).toEqual(['2026-02-10', '2026-01-10'])
  })
})
