import { beforeEach, describe, expect, it } from 'vitest'
import { builtinSessionId, builtinTextId, CORE_TEXTS, loadBuiltinTexts } from '@/content'
import { db } from '@/db/schema'
import { resetDb } from '@/test/db'
import {
  applyContentPreferences,
  applyGrammaticalForm,
  applyLanguage,
  defaultPinnedSessionKey,
  SEED_VERSION,
  seedBuiltins,
  seedCore,
  seedLibrary,
} from './seed'
import { readSettings, updateAppSettings, updateMeta } from './settings'
import { getActiveSegments } from './texts'

const CORE_KEYS = new Set(CORE_TEXTS.map((def) => def.key))
const isLibraryPrayer = (key: string | undefined) => key !== undefined && !CORE_KEYS.has(key)
/** Visible core builtins (the prayer library is checked apart: 316 keys would drown the lists). */
const visibleTexts = async () =>
  (await db.texts.toArray())
    .filter((t) => !t.archived && !isLibraryPrayer(t.builtinKey))
    .map((t) => t.builtinKey)
    .sort()
const visibleLibraryPrayers = async () =>
  (await db.texts.toArray()).filter((t) => !t.archived && isLibraryPrayer(t.builtinKey)).length
const LIBRARY_PRAYERS = (await loadBuiltinTexts()).filter((def) => isLibraryPrayer(def.key)).length

beforeEach(async () => {
  await resetDb()
  await updateAppSettings({ uiLang: 'pl', contentFocus: 'both', grammaticalForm: 'n' })
})

// Since the Orthodox prayer book (DECISIONS #138) the library is ~600 texts and ~11k sentences; re-seeding it in
// fake-indexeddb takes seconds, so these get more than the default 5 s too.
describe('seedBuiltins', { timeout: 20_000 }, () => {
  it('inserts all builtin texts and sessions once', async () => {
    await seedBuiltins(10)
    expect(await db.texts.count()).toBe((await loadBuiltinTexts()).length)
    expect(await db.sessionTemplates.count()).toBe(6)
    expect((await readSettings()).meta.seedVersion).toBe(SEED_VERSION)
    const segmentsBefore = await db.segments.count()
    await seedBuiltins(20)
    expect(await db.segments.count()).toBe(segmentsBefore)
    expect((await db.texts.get(builtinTextId('pl.ojcze-nasz')))?.updatedAt).toBe(10)
  })

  it('shows builtins of both languages together (both focus) and pins the morning affirmations for Polish', async () => {
    await seedBuiltins()
    expect(await visibleTexts()).toEqual([
      'en.glory-be',
      'en.lords-prayer',
      'en.morning',
      'en.psalm-23',
      'en.psalm-91',
      'en.through-christ',
      'en.verses-of-strength',
      'pl.aniele-bozy',
      'pl.chwala-ojcu',
      'pl.ojcze-nasz',
      'pl.poranek',
      'pl.przez-jezusa-chrystusa',
    ])
    // No Polish prayer session since the rosary decade left (DECISIONS #135).
    const morning = await db.sessionTemplates.get(builtinSessionId('pl.poranne-afirmacje'))
    expect(morning).toMatchObject({ pinned: true, archived: false, source: 'builtin' })
    expect(morning?.items).toEqual([{ textId: builtinTextId('pl.poranek'), repeat: 1 }])
  })

  it('seeds the prayer library with what each text is for, visible under the content focus', async () => {
    await seedBuiltins()
    expect(LIBRARY_PRAYERS).toBeGreaterThan(200)
    expect(await visibleLibraryPrayers()).toBe(LIBRARY_PRAYERS)
    expect((await db.texts.get(builtinTextId('en.life-sleep-nightmares')))?.needs).toEqual(['sleep', 'warfare'])
    expect((await db.texts.get(builtinTextId('pl.life-sleep-nightmares')))?.needs).toEqual(['sleep', 'warfare'])
    expect((await db.texts.get(builtinTextId('pl.ojcze-nasz')))?.needs).toEqual(['traditional'])
  })

  it('writes the note read before a prayer, and none where a text has no note (DECISIONS #132)', async () => {
    await seedBuiltins()
    expect((await db.texts.get(builtinTextId('en.stronghold-paranoia')))?.note).toContain('Proverbs 18:11')
    expect((await db.texts.get(builtinTextId('pl.stronghold-paranoia')))?.note).toContain('Prz 18,11')
    expect(await db.texts.get(builtinTextId('pl.ojcze-nasz'))).not.toHaveProperty('note')
  })

  it('writes the set of a part of a prayer split for its size, and none elsewhere (DECISIONS #144)', async () => {
    await seedBuiltins()
    expect((await db.texts.get(builtinTextId('en.points-witchcraft-burial')))?.set).toEqual({
      key: 'points-against-witchcraft',
      title: 'Against Witchcraft',
      part: 2,
      parts: 14,
    })
    expect((await db.texts.get(builtinTextId('pl.points-witchcraft-burial')))?.set?.title).toBe('Przeciw czarom')
    expect(await db.texts.get(builtinTextId('pl.ojcze-nasz'))).not.toHaveProperty('set')
  })

  it('gives the texts of an older seed their needs when content is re-seeded', async () => {
    await seedBuiltins()
    await db.texts.update(builtinTextId('en.psalm-91'), { needs: undefined })
    await updateMeta({ seedVersion: 2 })
    await seedBuiltins()
    expect((await db.texts.get(builtinTextId('en.psalm-91')))?.needs).toEqual(['scripture', 'protection'])
  })

  it('uses the neutral form of the Polish affirmations by default', async () => {
    await seedBuiltins()
    const segments = await getActiveSegments(builtinTextId('pl.poranek'))
    expect(segments).toHaveLength(10)
    expect(segments[0]?.content).toBe('Zachowuję spokój i skupienie.')
  })

  it('keeps user choices (hidden, pinned) when content is re-seeded', async () => {
    await seedBuiltins()
    await db.texts.update(builtinTextId('pl.aniele-bozy'), { archived: true })
    await db.sessionTemplates.update(builtinSessionId('pl.poranne-afirmacje'), { pinned: false })
    await updateMeta({ seedVersion: 0 })
    await seedBuiltins()
    expect((await db.texts.get(builtinTextId('pl.aniele-bozy')))?.archived).toBe(true)
    expect((await db.sessionTemplates.get(builtinSessionId('pl.poranne-afirmacje')))?.pinned).toBe(false)
  })
})

describe('seedCore and seedLibrary (the app awaits only the core, DECISIONS #126)', () => {
  it('writes the core texts and sessions first and the library after, then marks the version', async () => {
    expect(await seedCore()).toBe(true)
    expect(await db.texts.count()).toBe(12)
    expect(await db.sessionTemplates.count()).toBe(6)
    expect((await readSettings()).meta.seedVersion).toBeLessThan(SEED_VERSION)
    await seedLibrary()
    expect(await visibleLibraryPrayers()).toBe(LIBRARY_PRAYERS)
    expect((await readSettings()).meta.seedVersion).toBe(SEED_VERSION)
    expect(await seedCore()).toBe(false)
  })

  it('applies a focus chosen before the library arrives', async () => {
    await seedCore()
    await updateAppSettings({ contentFocus: 'affirmations' })
    await applyContentPreferences('pl', 'affirmations')
    await seedLibrary()
    expect(await visibleLibraryPrayers()).toBe(0)
  })

  it('writes the library in a grammatical form chosen before it arrives, without stray sentences', async () => {
    const def = (await loadBuiltinTexts()).find((d) => d.key.startsWith('pl.life-') && d.variants)
    if (!def?.variants) throw new Error('no gendered library prayer')
    await seedCore()
    await updateAppSettings({ grammaticalForm: 'f' })
    await applyGrammaticalForm('f')
    expect(await db.segments.where('textId').equals(builtinTextId(def.key)).count()).toBe(0)
    await seedLibrary()
    const segments = await getActiveSegments(builtinTextId(def.key))
    expect(segments.map((segment) => segment.content)).toEqual(def.variants.f)
    expect(await db.segments.where('textId').equals(builtinTextId(def.key)).count()).toBe(def.variants.f.length)
  })

  it('leaves the content version of a backup restored meanwhile, so the next start updates its texts (DECISIONS #171)', async () => {
    await seedCore()
    const core = await db.texts.count()
    const seeding = seedLibrary(Date.now(), { pauseMs: 5 })
    while ((await db.texts.count()) === core) await new Promise((resolve) => setTimeout(resolve, 5))
    await updateMeta({ installedAt: 12_345, seedVersion: SEED_VERSION - 1 }) // what a restore puts in place
    await seeding
    expect((await readSettings()).meta.seedVersion).toBe(SEED_VERSION - 1)
  }, 20_000)
})

describe('applyContentPreferences', () => {
  beforeEach(() => seedBuiltins())

  it('affirmations focus shows affirmation texts in both languages and pins the English morning set', async () => {
    await applyContentPreferences('en', 'affirmations')
    expect(await visibleTexts()).toEqual(['en.morning', 'en.through-christ', 'pl.poranek', 'pl.przez-jezusa-chrystusa'])
    const sessions = (await db.sessionTemplates.toArray()).filter((s) => !s.archived)
    expect(sessions.map((s) => [s.builtinKey, s.pinned])).toEqual([
      ['en.morning-affirmations', true],
      ['en.through-christ-session', false],
      ['pl.poranne-afirmacje', false],
      ['pl.przez-jezusa-chrystusa-sesja', false],
    ])
    expect(await visibleLibraryPrayers()).toBe(0)
  })

  it('prayers focus shows prayer texts in both languages', async () => {
    await applyContentPreferences('pl', 'prayers')
    expect(await visibleTexts()).toEqual([
      'en.glory-be',
      'en.lords-prayer',
      'en.psalm-23',
      'en.psalm-91',
      'en.verses-of-strength',
      'pl.aniele-bozy',
      'pl.chwala-ojcu',
      'pl.ojcze-nasz',
    ])
    expect(await visibleLibraryPrayers()).toBe(LIBRARY_PRAYERS)
  })

  it('own texts hides every builtin', async () => {
    await applyContentPreferences('pl', 'own')
    expect(await visibleTexts()).toEqual([])
    expect(await visibleLibraryPrayers()).toBe(0)
    expect(defaultPinnedSessionKey('pl', 'own')).toBeNull()
  })

  it('picks the default pinned session per language and focus', () => {
    // Polish has no prayer session (DECISIONS #135): both kinds fall back to its affirmations, prayers alone pin nothing.
    expect(defaultPinnedSessionKey('pl', 'both')).toBe('pl.poranne-afirmacje')
    expect(defaultPinnedSessionKey('pl', 'prayers')).toBeNull()
    expect(defaultPinnedSessionKey('pl', 'affirmations')).toBe('pl.poranne-afirmacje')
    expect(defaultPinnedSessionKey('en', 'both')).toBe('en.morning-affirmations')
    expect(defaultPinnedSessionKey('en', 'prayers')).toBe('en.psalm-91-session')
  })
})

// A form switch drops ~300 sentences of the whole library; fake-indexeddb cleans its indexes linearly per delete
// (~13 ms each over 7.5k segments), which a real IndexedDB does not — so these two get more than the default 5 s.
describe('applyGrammaticalForm', { timeout: 20_000 }, () => {
  it('switches gendered sentences and keeps the ids of neutral ones', async () => {
    await seedBuiltins()
    const id = builtinTextId('pl.poranek')
    const before = await getActiveSegments(id)
    await applyGrammaticalForm('f')
    const after = await getActiveSegments(id)
    expect(after[0]?.content).toBe('Jestem spokojna i skupiona.')
    expect(after[5]?.content).toBe('Jestem wdzięczna za to, co mam.')
    const kept = after.filter((segment, i) => segment.id === before[i]?.id)
    expect(kept).toHaveLength(8)
    expect((await db.texts.get(id))?.body.split('\n')[0]).toBe('Jestem spokojna i skupiona.')
  })

  it('speaks the Polish prayer library in the chosen form too', async () => {
    const def = (await loadBuiltinTexts()).find((d) => d.key.startsWith('pl.life-') && d.variants)
    const variants = def?.variants
    if (!def || !variants) throw new Error('no gendered library prayer')
    const index = variants.m.findIndex((sentence, i) => sentence !== variants.f[i])
    await seedBuiltins()
    const id = builtinTextId(def.key)
    expect((await getActiveSegments(id))[index]?.content).toBe(variants.n[index])
    await applyGrammaticalForm('f')
    expect((await getActiveSegments(id))[index]?.content).toBe(variants.f[index])
  })
})

describe('applyLanguage', () => {
  it('pins the default session of the new language when none of its sessions is pinned', async () => {
    await updateAppSettings({ uiLang: 'pl', contentFocus: 'both' })
    await seedBuiltins()
    expect((await db.sessionTemplates.get(builtinSessionId('pl.poranne-afirmacje')))?.pinned).toBe(true)

    await applyLanguage('en', 'both')
    expect((await db.sessionTemplates.get(builtinSessionId('en.morning-affirmations')))?.pinned).toBe(true)
    // The Polish pin stays for when the language is switched back.
    expect((await db.sessionTemplates.get(builtinSessionId('pl.poranne-afirmacje')))?.pinned).toBe(true)
  })

  it('leaves the pins alone when the language already has a pinned session', async () => {
    await updateAppSettings({ uiLang: 'pl', contentFocus: 'both' })
    await seedBuiltins()
    await db.sessionTemplates.update(builtinSessionId('en.psalm-91-session'), { pinned: true })
    await applyLanguage('en', 'both')
    expect((await db.sessionTemplates.get(builtinSessionId('en.morning-affirmations')))?.pinned).toBe(false)
  })
})
