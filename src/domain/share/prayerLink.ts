import { renamedKey } from '@/domain/backup/renamed'
import { countWords } from '@/domain/text/countWords'
import { LANGS, TEXT_TYPES, type Lang, type SplitMode, type TextType } from '@/domain/types'

/*
 * A prayer passed on through a link (DECISIONS #149). There is no server: a library prayer is named by its key (every
 * copy of Teleo has it), an own prayer carries its words in the link — compressed, base64url, after the `#`, so it never
 * reaches a server log. Links travel through other apps: what comes back is checked as strictly as the editor checks.
 */

/** An own prayer as it travels: what the editor needs to make it again. */
export interface OwnPrayer {
  title: string
  lang: Lang
  type: TextType
  splitMode: SplitMode
  sentences: string[]
  needs?: string[]
  note?: string
}

export type SharedPrayerRef = { kind: 'builtin'; key: string } | { kind: 'own'; code: string }

/** Past this many characters a code is not offered as a link (some apps cut long addresses). */
export const MAX_PRAYER_CODE = 12_000
/** The editor's limits (`src/services/texts.ts`), repeated here: the domain does not reach into services. */
const MAX_TITLE = 120
const MAX_SENTENCES = 150
const MAX_SENTENCE_WORDS = 80
const MAX_NOTE = 4_000
const MAX_NEEDS = 6
/** No prayer within the limits comes near this; a "zip bomb" stops here. */
const MAX_JSON_BYTES = 256 * 1024
const SPLIT_MODES: readonly SplitMode[] = ['sentence', 'line']
const KEYS = new Set(['v', 'title', 'lang', 'type', 'split', 'sentences', 'needs', 'note'])
const BUILTIN_KEY = /^(pl|en)\.[a-z0-9-]{1,80}$/
const CODE = /^[A-Za-z0-9_-]+$/
/** First letter of a code: how the rest is packed. */
const DEFLATED = 'z'
const PLAIN = 'j'

export const isBuiltinKey = (key: string): boolean => BUILTIN_KEY.test(key)

/** The hash part of a shared prayer's address (put after the app's own address). */
export function sharedPrayerHash(ref: SharedPrayerRef): string {
  return ref.kind === 'builtin' ? `#/p?k=${ref.key}` : `#/p?t=${ref.code}`
}

/** What the `/p` screen was opened with, or `null`. */
export function parseSharedPrayer(params: URLSearchParams): SharedPrayerRef | null {
  const key = params.get('k')
  if (key !== null) {
    const renamed = renamedKey(key)
    return isBuiltinKey(renamed) ? { kind: 'builtin', key: renamed } : null
  }
  const code = params.get('t')
  return code && CODE.test(code) ? { kind: 'own', code } : null
}

function toBase64url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

function fromBase64url(text: string): Uint8Array {
  const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

/** Reads a stream to its end, refusing more than `limit` bytes. */
async function readAll(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array> {
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      throw new Error('too large')
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

const through = (bytes: Uint8Array, transform: ReadableWritablePair<Uint8Array, BufferSource>, limit: number) =>
  readAll(new Blob([bytes as BlobPart]).stream().pipeThrough(transform), limit)

const canCompress = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function'

/** The code of an own prayer: deflated where the browser can, plain JSON otherwise. */
export async function encodeOwnPrayer(prayer: OwnPrayer): Promise<string> {
  const json = JSON.stringify({
    v: 1,
    title: prayer.title,
    lang: prayer.lang,
    type: prayer.type,
    split: prayer.splitMode,
    sentences: prayer.sentences,
    ...(prayer.needs?.length ? { needs: prayer.needs } : {}),
    ...(prayer.note ? { note: prayer.note } : {}),
  })
  const bytes = new TextEncoder().encode(json)
  if (!canCompress()) return PLAIN + toBase64url(bytes)
  return DEFLATED + toBase64url(await through(bytes, new CompressionStream('deflate-raw'), MAX_JSON_BYTES))
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= max

function isSentence(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const words = countWords(value)
  return words > 0 && words <= MAX_SENTENCE_WORDS
}

function toPrayer(value: unknown): OwnPrayer | null {
  if (!isObject(value) || Object.keys(value).some((key) => !KEYS.has(key))) return null
  const { v, title, lang, type, split, sentences, needs, note } = value
  if (v !== 1 || !isText(title, MAX_TITLE)) return null
  if (!(LANGS as readonly unknown[]).includes(lang) || !(TEXT_TYPES as readonly unknown[]).includes(type)) return null
  if (!(SPLIT_MODES as readonly unknown[]).includes(split)) return null
  if (!Array.isArray(sentences) || sentences.length === 0 || sentences.length > MAX_SENTENCES || !sentences.every(isSentence)) return null
  if (needs !== undefined && (!Array.isArray(needs) || needs.length > MAX_NEEDS || !needs.every((need) => typeof need === 'string' && /^[a-z0-9-]{1,40}$/.test(need)))) {
    return null
  }
  if (note !== undefined && !isText(note, MAX_NOTE)) return null
  return {
    title: (title as string).trim(),
    lang: lang as Lang,
    type: type as TextType,
    splitMode: split as SplitMode,
    sentences: (sentences as string[]).map((sentence) => sentence.trim()),
    ...(Array.isArray(needs) && needs.length ? { needs: needs as string[] } : {}),
    ...(typeof note === 'string' ? { note } : {}),
  }
}

/** The prayer in a code, or `null` for anything damaged, too big or not a prayer the editor would take. */
export async function decodeOwnPrayer(code: string): Promise<OwnPrayer | null> {
  if (code.length < 2 || code.length > MAX_PRAYER_CODE || !CODE.test(code)) return null
  const packing = code[0]
  try {
    const packed = fromBase64url(code.slice(1))
    let bytes: Uint8Array
    if (packing === PLAIN) bytes = packed
    else if (packing === DEFLATED && canCompress()) bytes = await through(packed, new DecompressionStream('deflate-raw'), MAX_JSON_BYTES)
    else return null
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return toPrayer(JSON.parse(json))
  } catch {
    return null
  }
}
