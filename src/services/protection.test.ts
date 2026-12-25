import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/schema'
import { resetDb } from '@/test/db'
import { changedSince, hasOwnData, markBackupDone } from './backup'
import { readProtection } from './protection'
import { seedCore } from './seed'
import { createText } from './texts'

beforeEach(resetDb)

describe('readProtection (DECISIONS #177)', () => {
  it('the seeded prayers are not the user’s: nothing to protect yet', async () => {
    await seedCore()
    expect(await hasOwnData()).toBe(false)
    expect((await readProtection()).state).toBe('nothing')
  })

  it('an own text is something to protect, and a fresh copy quiets it', async () => {
    await seedCore()
    await createText({ title: 'Moja', type: 'prayer', lang: 'pl', splitMode: 'line', segments: ['Panie, dziękuję Ci za dziś.'] })
    expect(await hasOwnData()).toBe(true)
    expect((await readProtection()).state).not.toBe('nothing')
    await markBackupDone(Date.now() + 1)
    expect((await readProtection(Date.now() + 2)).state).toBe('fresh')
  })

  it('a re-seeded library is no change of the user’s; a prayer they hid is', async () => {
    await seedCore()
    const saved = Date.now()
    await markBackupDone(saved)
    await db.texts.where('source').equals('builtin').modify({ updatedAt: saved + 10 })
    expect(await changedSince(saved)).toBe(false)
    const first = (await db.texts.where('source').equals('builtin').first())!
    await db.texts.update(first.id, { archived: true, updatedAt: saved + 20 })
    expect(await changedSince(saved)).toBe(true)
  })
})
