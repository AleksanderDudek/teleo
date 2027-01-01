import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/schema'
import { resetDb } from '@/test/db'
import { changedSince, exportBackup, hasOwnData, importBackupJson } from './backup'
import { createExperiment, ExperimentError, setExperimentIntention } from './experiments'
import { createIntention, deleteIntention, IntentionError, photosOf, saveIntention, setAnswered, type NewPhoto } from './intentions'
import { createText } from './texts'

const photo = (name: string): NewPhoto => ({ data: `data:image/webp;base64,${name}AAAA`, thumb: `data:image/webp;base64,${name}BBBB`, width: 1280, height: 960 })
const prayer = () => createText({ title: 'Psalm', type: 'prayer', lang: 'en', splitMode: 'sentence', segments: ['Have mercy on me.'] })

beforeEach(resetDb)

describe('the dream gallery', () => {
  it('keeps an intention with its line breaks and photographs, the first as the cover', async () => {
    const row = await createIntention({ title: ' A home ', body: 'With a garden.\r\n\r\n\r\n\r\nAnd light.  ', photos: [photo('a'), photo('b')] }, 1000)
    expect(row).toMatchObject({ title: 'A home', body: 'With a garden.\n\nAnd light.', photoCount: 2, cover: photo('a').thumb, createdAt: 1000 })
    expect((await photosOf(row.id)).map(({ order, data }) => [order, data])).toEqual([
      [0, photo('a').data],
      [1, photo('b').data],
    ])
    expect(await hasOwnData()).toBe(true)
    expect(await changedSince(999)).toBe(true)
    expect(await changedSince(1000)).toBe(false)
  })

  it('refuses an empty intention and a picture that is not one of ours', async () => {
    await expect(createIntention({ title: ' ', body: '\n', photos: [] })).rejects.toMatchObject({ code: 'empty' })
    await expect(createIntention({ title: 'x', body: '', photos: [{ ...photo('a'), data: 'data:image/svg+xml;base64,AAAA' }] })).rejects.toBeInstanceOf(IntentionError)
    expect(await db.intentions.count()).toBe(0)
    expect(await db.intentionPhotos.count()).toBe(0)
  })

  it('keeps at most six photographs', async () => {
    const row = await createIntention({ title: 'x', body: '', photos: Array.from({ length: 9 }, (_, index) => photo(`p${index}`)) })
    expect(row.photoCount).toBe(6)
    expect(await db.intentionPhotos.count()).toBe(6)
  })

  it('on saving keeps, drops and adds photographs, and moves the cover', async () => {
    const row = await createIntention({ title: 'x', body: '', photos: [photo('a'), photo('b')] }, 1000)
    const [a, b] = await photosOf(row.id)
    const saved = await saveIntention(row.id, { title: 'y', body: 'more', photos: [{ id: b!.id }, photo('c')] }, 2000)
    expect(saved).toMatchObject({ title: 'y', body: 'more', photoCount: 2, cover: photo('b').thumb, createdAt: 1000, updatedAt: 2000 })
    const photos = await photosOf(row.id)
    expect(photos.map(({ data }) => data)).toEqual([photo('b').data, photo('c').data])
    expect(await db.intentionPhotos.get(a!.id)).toBeUndefined()
    // No photograph left: no cover either.
    expect((await saveIntention(row.id, { title: 'y', body: '', photos: [] }, 3000)).cover).toBeUndefined()
    expect(await db.intentionPhotos.count()).toBe(0)
  })

  it('marks an intention answered and asked for again', async () => {
    const row = await createIntention({ title: 'x', body: '', photos: [] }, 1000)
    await setAnswered(row.id, true, 2000)
    expect(await db.intentions.get(row.id)).toMatchObject({ answeredAt: 2000, updatedAt: 2000 })
    await setAnswered(row.id, false, 3000)
    expect((await db.intentions.get(row.id))?.answeredAt).toBeUndefined()
  })

  it('travels in a backup, photographs included', async () => {
    const row = await createIntention({ title: 'A home', body: 'With a garden.', photos: [photo('a')] }, 1000)
    const file = JSON.stringify(await exportBackup(2000))
    await deleteIntention(row.id)
    expect(await db.intentionPhotos.count()).toBe(0)
    expect(await importBackupJson(file, 3000)).toEqual({ ok: true })
    expect(await db.intentions.get(row.id)).toMatchObject({ title: 'A home', cover: photo('a').thumb })
    expect((await photosOf(row.id))[0]?.data).toBe(photo('a').data)
  })
})

describe('an intention in an experiment', () => {
  it('words written for an experiment become an intention of the gallery', async () => {
    const text = await prayer()
    const e = await createExperiment({ prayer: { kind: 'text', textId: text.id }, title: text.title, days: 7, intention: 'Peace at home\n\nFor all of us.' }, 1000)
    const kept = await db.intentions.get(e.intentionId!)
    expect(kept).toMatchObject({ title: '', body: 'Peace at home\n\nFor all of us.' })
    expect(e.intention).toBe('Peace at home')
  })

  it('an experiment without words keeps no intention', async () => {
    const text = await prayer()
    const e = await createExperiment({ prayer: { kind: 'text', textId: text.id }, title: text.title, days: 7, intention: '  ' }, 1000)
    expect(e.intentionId).toBeUndefined()
    expect(await db.intentions.count()).toBe(0)
  })

  it('takes an intention of the gallery, follows its name, and outlives it', async () => {
    const text = await prayer()
    const row = await createIntention({ title: 'A home', body: 'With a garden.', photos: [photo('a')] }, 1000)
    const e = await createExperiment({ prayer: { kind: 'text', textId: text.id }, title: text.title, days: 7, intention: '', intentionId: row.id }, 1000)
    expect(e).toMatchObject({ intention: 'A home', intentionId: row.id })
    expect(await db.intentions.count()).toBe(1)

    await saveIntention(row.id, { title: 'Our home', body: '', photos: [] }, 2000)
    expect((await db.experiments.get(e.id))?.intention).toBe('Our home')

    await deleteIntention(row.id, 3000)
    const after = await db.experiments.get(e.id)
    expect(after?.intention).toBe('Our home')
    expect(after?.intentionId).toBeUndefined()
  })

  it('an experiment can be given an intention later; one that is gone is refused', async () => {
    const text = await prayer()
    const e = await createExperiment({ prayer: { kind: 'text', textId: text.id }, title: text.title, days: 7, intention: '' }, 1000)
    const row = await createIntention({ title: 'Healing', body: '', photos: [] }, 1000)
    await setExperimentIntention(e.id, row.id, 2000)
    expect(await db.experiments.get(e.id)).toMatchObject({ intention: 'Healing', intentionId: row.id })
    await expect(setExperimentIntention(e.id, 'gone')).rejects.toBeInstanceOf(ExperimentError)
    await expect(createExperiment({ prayer: { kind: 'text', textId: text.id }, title: text.title, days: 7, intention: '', intentionId: 'gone' })).rejects.toMatchObject({ code: 'noIntention' })
  })
})
