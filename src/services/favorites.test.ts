import { beforeEach, describe, expect, it } from 'vitest'
import { builtinTextId } from '@/content'
import { db } from '@/db/schema'
import { resetDb } from '@/test/db'
import { forgetSavedSentence, keepSavedSentence, savedSentences, toggleFavorite, toggleSavedSentence } from './favorites'
import { seedBuiltins, seedCore } from './seed'
import { updateAppSettings, updateMeta } from './settings'
import { createText, deleteUserText, getActiveSegments } from './texts'

const GLORY_BE = builtinTextId('pl.chwala-ojcu')

beforeEach(async () => {
  await resetDb()
  await updateAppSettings({ uiLang: 'pl', contentFocus: 'both', dayStartHour: 3 })
  await seedBuiltins()
})

describe('favourite texts (DECISIONS #154)', () => {
  it('a star marks a text, a second one takes the mark away', async () => {
    expect(await toggleFavorite(GLORY_BE, 100)).toBe(true)
    expect(await db.favorites.toArray()).toEqual([{ textId: GLORY_BE, createdAt: 100 }])
    expect(await toggleFavorite(GLORY_BE, 200)).toBe(false)
    expect(await db.favorites.count()).toBe(0)
  })

  it('refuses a text that does not exist', async () => {
    await expect(toggleFavorite('builtin:pl.nothing')).rejects.toThrow('no text builtin:pl.nothing')
  })

  it('survives a re-seed of the library, which rewrites the builtin text rows', async () => {
    await toggleFavorite(GLORY_BE, 100)
    await updateMeta({ seedVersion: 0 })
    expect(await seedCore()).toBe(true) // Glory Be is a core text: its row is written anew
    expect(await db.favorites.get(GLORY_BE)).toEqual({ textId: GLORY_BE, createdAt: 100 })
  })

  it('goes with an own text when it is deleted; its saved sentences stay, with its title', async () => {
    const text = await createText({ title: 'Moja', type: 'prayer', lang: 'pl', splitMode: 'sentence', segments: ['Panie, prowadź mnie.'] })
    const [segment] = await getActiveSegments(text.id)
    await toggleFavorite(text.id)
    await toggleSavedSentence(text.id, segment!.id)
    await deleteUserText(text.id)
    expect(await db.favorites.count()).toBe(0)
    expect(await savedSentences('pl')).toMatchObject([{ textId: text.id, title: 'Moja', content: 'Panie, prowadź mnie.' }])
  })
})

describe('saved sentences (DECISIONS #154)', () => {
  it('keeps a sentence with its words, place, language, type and the title of its text', async () => {
    const [, second] = await getActiveSegments(GLORY_BE)
    expect(await toggleSavedSentence(GLORY_BE, second!.id, 100)).toBe(true)
    expect(await savedSentences('pl')).toEqual([
      expect.objectContaining({ textId: GLORY_BE, segmentId: second!.id, order: second!.order, content: second!.content, lang: 'pl', type: 'prayer', title: 'Chwała Ojcu', createdAt: 100 }),
    ])
    expect(await savedSentences('en')).toEqual([])
  })

  it('a second star takes it away, even when the sentence row was replaced since (found by its words)', async () => {
    const [first] = await getActiveSegments(GLORY_BE)
    await toggleSavedSentence(GLORY_BE, first!.id)
    // A re-seed in another grammatical form or a new content version may give the same words a new row.
    await db.savedSentences.toCollection().modify({ segmentId: 'an-old-row' })
    expect(await toggleSavedSentence(GLORY_BE, first!.id)).toBe(false)
    expect(await db.savedSentences.count()).toBe(0)
  })

  it('takes a sentence away and puts it back (undo)', async () => {
    const [first] = await getActiveSegments(GLORY_BE)
    await toggleSavedSentence(GLORY_BE, first!.id)
    const [row] = await savedSentences('pl')
    await forgetSavedSentence(row!.id)
    expect(await savedSentences('pl')).toEqual([])
    await keepSavedSentence(row!)
    expect(await savedSentences('pl')).toEqual([row])
  })

  it('refuses a sentence of another text', async () => {
    const [first] = await getActiveSegments(GLORY_BE)
    await expect(toggleSavedSentence(builtinTextId('pl.ojcze-nasz'), first!.id)).rejects.toThrow('no sentence')
  })
})
