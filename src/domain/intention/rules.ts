/*
 * The dream gallery (DECISIONS #189): intentions one keeps before God — a title, words with their line breaks, and a few
 * photographs. An intention can be the request of a prayer experiment. Pure module.
 */

export const INTENTION_TITLE_MAX = 120
export const INTENTION_BODY_MAX = 5000
export const INTENTION_PHOTOS_MAX = 6
/** The long edge of a kept photograph and of the gallery's cover, in pixels. */
export const PHOTO_EDGE = 1280
export const COVER_EDGE = 480
/** A kept photograph as a data URL is never longer than this (about 1.1 MB of picture). */
export const PHOTO_DATA_MAX = 1_500_000

export interface Intention {
  id: string
  /** May be empty: the first line of the words then names it. */
  title: string
  /** The words, line breaks kept. */
  body: string
  /** A small picture of the first photograph (a data URL), for lists. */
  cover?: string
  photoCount: number
  /** Set when the prayer was answered. */
  answeredAt?: number
  createdAt: number
  updatedAt: number
}

export interface IntentionPhoto {
  id: string
  intentionId: string
  order: number
  /** The optimised picture, a data URL (`image/webp` or `image/jpeg`). */
  data: string
  /** The same picture small, for the gallery's cover and strips. */
  thumb: string
  width: number
  height: number
  createdAt: number
}

export const cleanTitle = (title: string): string => title.replace(/\s+/g, ' ').trim().slice(0, INTENTION_TITLE_MAX)

/** The words as they are kept: line breaks stay, trailing spaces and runs of empty lines go. */
export function cleanBody(body: string): string {
  return body
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, INTENTION_BODY_MAX)
    .trimEnd()
}

const firstLine = (body: string): string => cleanTitle(body.split('\n').find((line) => line.trim() !== '') ?? '')

/** What the intention is called: its title, else the first line of its words. */
export const intentionTitle = (intention: Pick<Intention, 'title' | 'body'>): string => intention.title || firstLine(intention.body)

/** The words under the title: all of them, without the line that already serves as the title. */
export function intentionText(intention: Pick<Intention, 'title' | 'body'>): string {
  if (intention.title) return intention.body
  const lines = intention.body.split('\n')
  const first = lines.findIndex((line) => line.trim() !== '')
  if (first < 0) return ''
  // A first line too long for a title is cut there: the whole of it must still be read.
  if (cleanTitle(lines[first] ?? '') !== (lines[first] ?? '').replace(/\s+/g, ' ').trim()) return intention.body
  return lines
    .slice(first + 1)
    .join('\n')
    .trim()
}

/** Something to keep: a title, words or a photograph. */
export const isWorthKeeping = (title: string, body: string, photos: number): boolean => cleanTitle(title) !== '' || cleanBody(body) !== '' || photos > 0

/** The size a picture of `width` × `height` is kept at: its long edge at most `edge`, never enlarged. */
export function fitWithin(width: number, height: number, edge: number): { width: number; height: number } {
  const long = Math.max(width, height)
  if (!(long > 0)) return { width: 0, height: 0 }
  const scale = Math.min(1, edge / long)
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

const PHOTO_DATA = /^data:image\/(?:webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/

/** A picture this app wrote: nothing else is ever put in an `<img>` (a backup file is not trusted). */
export const isPhotoData = (value: unknown): value is string => typeof value === 'string' && value.length <= PHOTO_DATA_MAX && PHOTO_DATA.test(value)

/** The photographs in their order, numbered from zero again. */
export const reordered = <T extends { order: number }>(photos: readonly T[]): T[] => photos.map((photo, order) => (photo.order === order ? photo : { ...photo, order }))

export type IntentionFilter = 'all' | 'waiting' | 'answered'

/** The gallery: those still asked for first, then the answered ones; newest first in each. */
export function galleryOrder<T extends Pick<Intention, 'answeredAt' | 'createdAt'>>(intentions: readonly T[], filter: IntentionFilter = 'all'): T[] {
  const shown = intentions.filter((item) => filter === 'all' || (filter === 'answered') === (item.answeredAt !== undefined))
  return [...shown].sort((a, b) => Number(a.answeredAt !== undefined) - Number(b.answeredAt !== undefined) || b.createdAt - a.createdAt)
}
