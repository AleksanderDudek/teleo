import type { MediaFormatId } from '@/domain/share/media'
import type { VideoKind } from './render'

/** A film made and ready to send. */
export interface MadeFilm {
  file: File
  kind: VideoKind
  seconds: number
}

/** What one kit (a prayer, the app) has made: pictures as they are drawn, films once finished. */
export interface KitStore {
  pictures: Map<MediaFormatId, Promise<File>>
  films: Map<MediaFormatId, MadeFilm>
  /** Object URLs of the files shown, released when the kit is dropped. */
  urls: Map<File, string>
}

/** The object URL a kit shows a file under, made once. */
export function urlFor(store: KitStore, file: File): string {
  let url = store.urls.get(file)
  if (!url) {
    url = URL.createObjectURL(file)
    store.urls.set(file, url)
  }
  return url
}

/** The last few kits stay made (a few MB each), so a share sheet opened again has everything at once. */
const KEEP = 3
const stores = new Map<string, KitStore>()

/**
 * The store of a kit (DECISIONS #166), by a key of what its pictures show: the same prayer in the same words and
 * language finds its pictures and films again; changed words make new ones. The least recently used kit is dropped.
 */
export function kitStore(key: string): KitStore {
  const known = stores.get(key)
  if (known) {
    stores.delete(key)
    stores.set(key, known)
    return known
  }
  const store: KitStore = { pictures: new Map(), films: new Map(), urls: new Map() }
  stores.set(key, store)
  for (const [oldKey, old] of stores) {
    if (stores.size <= KEEP) break
    for (const url of old.urls.values()) URL.revokeObjectURL(url)
    stores.delete(oldKey)
  }
  return store
}
