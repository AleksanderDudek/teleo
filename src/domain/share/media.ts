/*
 * Pictures and films for the social networks (DECISIONS #150): their sizes, how a prayer's words fill a picture, and
 * the timeline of a film. Pure: text is measured through a function the canvas code passes in.
 */

export type MediaFormatId = 'story' | 'post' | 'square' | 'wide'

export interface MediaFormat {
  width: number
  height: number
}

/** Story 9:16 (Stories, Reels, TikTok, Shorts, WhatsApp Status), post 4:5 (feeds), square 1:1, wide 16:9 (X, YouTube). */
export const MEDIA_FORMATS = {
  story: { width: 1080, height: 1920 },
  post: { width: 1080, height: 1350 },
  square: { width: 1080, height: 1080 },
  wide: { width: 1600, height: 900 },
} as const satisfies Record<MediaFormatId, MediaFormat>

export const IMAGE_FORMATS = ['story', 'post', 'square', 'wide'] as const satisfies readonly MediaFormatId[]
/** Films are watched upright or in a feed; a wide film is no network's first choice. */
export const VIDEO_FORMATS = ['story', 'post'] as const satisfies readonly MediaFormatId[]

/** Greedy line breaking: as many words on a line as fit `maxWidth`; a word wider than that gets a line of its own. */
export function wrapLines(text: string, maxWidth: number, measure: (text: string) => number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/u).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word
    if (line && measure(candidate) > maxWidth) {
      lines.push(line)
      line = word
    } else {
      line = candidate
    }
  }
  if (line) lines.push(line)
  return lines
}

export interface TypeScale {
  /** Font sizes tried, from `max` down to `min` by `step` (px). */
  max: number
  min: number
  step: number
  /** Line height and the gap between sentences, as multiples of the font size. */
  lineHeight: number
  gap: number
}

export interface SentencesFit {
  size: number
  /** The lines of each sentence shown. */
  lines: string[][]
  shown: number
  /** Sentences were left out (a "…" and "the whole prayer in Teleo" follow). */
  truncated: boolean
  height: number
}

const blockHeight = (lines: readonly string[][], size: number, scale: TypeScale) =>
  lines.reduce((sum, sentence) => sum + sentence.length * size * scale.lineHeight, 0) + Math.max(0, lines.length - 1) * size * scale.gap

/**
 * The sentences of a prayer in a box: the largest size at which all of them fit; at the smallest size, as many as fit
 * (always the first one).
 */
export function fitSentences(
  sentences: readonly string[],
  box: { width: number; height: number },
  scale: TypeScale,
  measure: (text: string, size: number) => number,
): SentencesFit {
  const linesAt = (size: number) => sentences.map((sentence) => wrapLines(sentence, box.width, (text) => measure(text, size)))
  for (let size = scale.max; size > scale.min; size -= scale.step) {
    const lines = linesAt(size)
    const height = blockHeight(lines, size, scale)
    if (height <= box.height) return { size, lines, shown: lines.length, truncated: false, height }
  }
  const size = scale.min
  const all = linesAt(size)
  let shown = 1
  while (shown < all.length && blockHeight(all.slice(0, shown + 1), size, scale) <= box.height) shown++
  const lines = all.slice(0, shown)
  return { size, lines, shown, truncated: shown < all.length, height: blockHeight(lines, size, scale) }
}

export type SceneKind = 'title' | 'sentence' | 'more' | 'end' | 'intro' | 'demo' | 'points'

export interface Scene {
  kind: SceneKind
  start: number
  duration: number
  /** The sentence shown (`sentence` scenes). */
  index?: number
  words?: number
}

export interface Timeline {
  scenes: Scene[]
  duration: number
  truncated: boolean
}

const TITLE_SECONDS = 2.5
const MORE_SECONDS = 2.5
const END_SECONDS = 3
/** A sentence's time: a moment to see it, the words at a calm speaking pace, a moment to read it whole. */
const SENTENCE_BASE = 1.4
const SECONDS_PER_WORD = 0.38
const SENTENCE_MIN = 3
const SENTENCE_MAX = 8
/** The words start lighting after this lead and are all lit this long before the scene ends. */
const LIGHT_LEAD = 0.4
const LIGHT_HOLD = 1
const FADE = 0.35

const countWordsOf = (sentence: string) => sentence.split(/\s+/u).filter(Boolean).length
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** A prayer's film: its title, its sentences one by one, as many as fit `maxSeconds`, then the address. */
export function prayerTimeline(sentences: readonly string[], { maxSeconds = 60 }: { maxSeconds?: number } = {}): Timeline {
  const scenes: Scene[] = []
  let start = 0
  const push = (scene: Omit<Scene, 'start'>) => {
    scenes.push({ ...scene, start })
    start += scene.duration
  }
  push({ kind: 'title', duration: TITLE_SECONDS })
  let truncated = false
  sentences.forEach((sentence, index) => {
    if (truncated) return
    const words = countWordsOf(sentence)
    const duration = clamp(SENTENCE_BASE + words * SECONDS_PER_WORD, SENTENCE_MIN, SENTENCE_MAX)
    const last = index === sentences.length - 1
    const room = maxSeconds - END_SECONDS - (last ? 0 : MORE_SECONDS)
    // The first sentence always comes: a film of a title alone says nothing.
    if (index > 0 && start + duration > room) {
      truncated = true
      return
    }
    push({ kind: 'sentence', duration, index, words })
  })
  if (truncated) push({ kind: 'more', duration: MORE_SECONDS })
  push({ kind: 'end', duration: END_SECONDS })
  return { scenes, duration: start, truncated }
}

/** The app's own film: Teleo and what it is for, a sentence lit as it is said, what it offers, the address. */
export function promoTimeline(demoWords: number): Timeline {
  const durations: Array<[SceneKind, number]> = [
    ['intro', 3.5],
    ['demo', clamp(SENTENCE_BASE + demoWords * SECONDS_PER_WORD + 1.5, 4.5, 7)],
    ['points', 4.5],
    ['end', 3.5],
  ]
  let start = 0
  const scenes = durations.map(([kind, duration]) => {
    const scene: Scene = { kind, start, duration, ...(kind === 'demo' ? { words: demoWords } : {}) }
    start += duration
    return scene
  })
  return { scenes, duration: start, truncated: false }
}

/** The scene on screen at `time` (the last one after the end). */
export function sceneAt(timeline: Timeline, time: number): Scene | undefined {
  return timeline.scenes.find((scene) => time >= scene.start && time < scene.start + scene.duration) ?? timeline.scenes.at(-1)
}

/** How many words of a sentence scene are lit at `time`. */
export function litWords(scene: Scene, time: number): number {
  const words = scene.words ?? 0
  const span = Math.max(0.1, scene.duration - LIGHT_LEAD - LIGHT_HOLD)
  const progress = clamp((time - scene.start - LIGHT_LEAD) / span, 0, 1)
  return Math.min(words, Math.floor(progress * words + 1e-9))
}

/** Opacity of a scene at `time`: fading in at its start (unless it is the cover) and out at its end. */
export function sceneOpacity(scene: Scene, time: number, { fadeIn = true }: { fadeIn?: boolean } = {}): number {
  const local = time - scene.start
  if (local < 0 || local > scene.duration) return 0
  return clamp(Math.min(fadeIn ? local / FADE : 1, (scene.duration - local) / FADE), 0, 1)
}

export interface FilmFrame {
  time: number
  duration: number
  /** What the frame shows: a frame whose key equals the previous one's need not be painted again. */
  key: string
}

/**
 * The frames to encode (DECISIONS #166): a film of prayer is mostly still — a sentence waits between two words
 * lighting up — so a frame lasts while `key(time)` stays the same, up to `maxHold` seconds (key frames keep coming and
 * the film seeks well). Times are whole frames at `fps`, from 0 to `duration`.
 */
export function filmFrames(duration: number, fps: number, key: (time: number) => string, maxHold = 0.5): FilmFrame[] {
  const total = Math.max(1, Math.ceil(duration * fps))
  const holdFrames = Math.max(1, Math.round(maxHold * fps))
  const frames: FilmFrame[] = []
  let start = 0
  let startKey = key(0)
  for (let frame = 1; frame <= total; frame++) {
    const nextKey = frame < total ? key(frame / fps) : ''
    if (frame === total || nextKey !== startKey || frame - start >= holdFrames) {
      frames.push({ time: start / fps, duration: (frame - start) / fps, key: startKey })
      start = frame
      startKey = nextKey
    }
  }
  return frames
}

/** What a prayer's film shows at `time` (see `paintPrayerFrame`): its scene, the scene's opacity and the words lit. */
export function prayerFrameKey(timeline: Timeline, time: number): string {
  const scene = sceneAt(timeline, time)
  if (!scene) return 'none'
  const opacity = Math.round(sceneOpacity(scene, time, { fadeIn: scene.start > 0 }) * 1000)
  const lit = scene.kind === 'sentence' ? litWords(scene, time) : 0
  return `${timeline.scenes.indexOf(scene)}:${opacity}:${lit}`
}
