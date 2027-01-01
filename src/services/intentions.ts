import { db } from '@/db/schema'
import type { IntentionPhotoRow, IntentionRow } from '@/db/types'
import { INTENTION_MAX } from '@/domain/experiment/rules'
import { cleanBody, cleanTitle, INTENTION_PHOTOS_MAX, intentionTitle, isPhotoData, isWorthKeeping } from '@/domain/intention/rules'
import { newId } from '@/lib/id'

/*
 * The dream gallery (DECISIONS #189): intentions and their photographs. Rules live in `src/domain/intention/rules.ts`;
 * a photograph arrives here already optimised (`src/lib/photo.ts`).
 */

export type IntentionErrorCode = 'empty' | 'notFound' | 'badPhoto'

export class IntentionError extends Error {
  readonly code: IntentionErrorCode
  constructor(code: IntentionErrorCode) {
    super(`Intention error: ${code}`)
    this.name = 'IntentionError'
    this.code = code
  }
}

/** A photograph just optimised, not kept yet. */
export interface NewPhoto {
  data: string
  thumb: string
  width: number
  height: number
}

/** A photograph of the form: one already kept (by id), or a new one. */
export type PhotoInput = { id: string } | NewPhoto

export interface IntentionInput {
  title: string
  body: string
  /** In their order; the first is the cover. Kept photographs left out are deleted. */
  photos: PhotoInput[]
}

const TABLES = () => [db.intentions, db.intentionPhotos, db.experiments]

export const photosOf = (intentionId: string): Promise<IntentionPhotoRow[]> => db.intentionPhotos.where('intentionId').equals(intentionId).sortBy('order')

/** Writes the photographs of `intentionId` as `inputs` say; returns the kept rows in order. Inside a transaction. */
async function writePhotos(intentionId: string, inputs: PhotoInput[], now: number): Promise<IntentionPhotoRow[]> {
  const before = new Map((await photosOf(intentionId)).map((photo) => [photo.id, photo]))
  const rows: IntentionPhotoRow[] = []
  for (const input of inputs.slice(0, INTENTION_PHOTOS_MAX)) {
    if ('id' in input) {
      const kept = before.get(input.id)
      // Named twice, or gone meanwhile: nothing to keep.
      if (!kept || rows.includes(kept)) continue
      rows.push(kept)
    } else {
      if (!isPhotoData(input.data) || !isPhotoData(input.thumb)) throw new IntentionError('badPhoto')
      rows.push({ id: newId(), intentionId, order: 0, data: input.data, thumb: input.thumb, width: Math.round(input.width), height: Math.round(input.height), createdAt: now })
    }
  }
  const ordered = rows.map((row, order) => ({ ...row, order }))
  const keep = new Set(ordered.map(({ id }) => id))
  await db.intentionPhotos.bulkDelete([...before.keys()].filter((id) => !keep.has(id)))
  await db.intentionPhotos.bulkPut(ordered)
  return ordered
}

/** The experiments praying for this intention show its name: kept in step. Inside a transaction. */
async function renameInExperiments(intention: IntentionRow, now: number): Promise<void> {
  const name = intentionTitle(intention).slice(0, INTENTION_MAX)
  await db.experiments
    .filter((row) => row.intentionId === intention.id && row.intention !== name)
    .modify((row) => {
      row.intention = name
      row.updatedAt = now
    })
}

export async function createIntention(input: IntentionInput, now = Date.now()): Promise<IntentionRow> {
  if (!isWorthKeeping(input.title, input.body, input.photos.length)) throw new IntentionError('empty')
  return db.transaction('rw', TABLES(), async () => {
    const id = newId()
    const photos = await writePhotos(id, input.photos, now)
    const row: IntentionRow = {
      id,
      title: cleanTitle(input.title),
      body: cleanBody(input.body),
      ...(photos[0] ? { cover: photos[0].thumb } : {}),
      photoCount: photos.length,
      createdAt: now,
      updatedAt: now,
    }
    await db.intentions.add(row)
    return row
  })
}

export async function saveIntention(id: string, input: IntentionInput, now = Date.now()): Promise<IntentionRow> {
  if (!isWorthKeeping(input.title, input.body, input.photos.length)) throw new IntentionError('empty')
  return db.transaction('rw', TABLES(), async () => {
    const before = await db.intentions.get(id)
    if (!before) throw new IntentionError('notFound')
    const photos = await writePhotos(id, input.photos, now)
    const { cover: _cover, ...rest } = before
    const row: IntentionRow = {
      ...rest,
      title: cleanTitle(input.title),
      body: cleanBody(input.body),
      ...(photos[0] ? { cover: photos[0].thumb } : {}),
      photoCount: photos.length,
      updatedAt: now,
    }
    await db.intentions.put(row)
    await renameInExperiments(row, now)
    return row
  })
}

/** Marks the intention answered, or asked for again. */
export async function setAnswered(id: string, answered: boolean, now = Date.now()): Promise<void> {
  await db.transaction('rw', db.intentions, async () => {
    const row = await db.intentions.get(id)
    if (!row || (row.answeredAt !== undefined) === answered) return
    const { answeredAt: _answeredAt, ...rest } = row
    await db.intentions.put({ ...rest, ...(answered ? { answeredAt: now } : {}), updatedAt: now })
  })
}

/** Removes an intention and its photographs. An experiment that prayed for it keeps its name, in words only. */
export async function deleteIntention(id: string, now = Date.now()): Promise<void> {
  await db.transaction('rw', TABLES(), async () => {
    await db.intentionPhotos.where('intentionId').equals(id).delete()
    await db.intentions.delete(id)
    await db.experiments
      .filter((row) => row.intentionId === id)
      .modify((row) => {
        delete row.intentionId
        row.updatedAt = now
      })
  })
}
