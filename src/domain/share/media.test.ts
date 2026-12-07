import { describe, expect, it } from 'vitest'
import {
  fitSentences,
  IMAGE_FORMATS,
  litWords,
  MEDIA_FORMATS,
  prayerTimeline,
  promoTimeline,
  sceneAt,
  sceneOpacity,
  VIDEO_FORMATS,
  wrapLines,
} from './media'

/** A monospaced stand-in for canvas text: every character is `size / 2` wide. */
const mono = (text: string, size = 20) => text.length * (size / 2)

describe('formats for the networks (DECISIONS #150)', () => {
  it('match what each network asks for', () => {
    expect(MEDIA_FORMATS.story).toMatchObject({ width: 1080, height: 1920 })
    expect(MEDIA_FORMATS.post).toMatchObject({ width: 1080, height: 1350 })
    expect(MEDIA_FORMATS.square).toMatchObject({ width: 1080, height: 1080 })
    expect(MEDIA_FORMATS.wide).toMatchObject({ width: 1600, height: 900 })
    expect(IMAGE_FORMATS).toEqual(['story', 'post', 'square', 'wide'])
    expect(VIDEO_FORMATS).toEqual(['story', 'post'])
  })
})

describe('wrapLines', () => {
  it('breaks between words at the width', () => {
    expect(wrapLines('Ojcze nasz, który jesteś w niebie', 120, (text) => mono(text))).toEqual(['Ojcze nasz,', 'który jesteś', 'w niebie'])
  })

  it('gives a word wider than the line a line of its own', () => {
    expect(wrapLines('a niekształtowna b', 60, (text) => mono(text))).toEqual(['a', 'niekształtowna', 'b'])
  })

  it('has no lines for no words', () => {
    expect(wrapLines('   ', 100, (text) => mono(text))).toEqual([])
  })
})

describe('fitSentences', () => {
  const sizes = { max: 40, min: 20, step: 4, lineHeight: 1.25, gap: 0.6 }

  it('takes the largest size at which every sentence fits', () => {
    const fit = fitSentences(['Amen.', 'Alleluja.'], { width: 400, height: 400 }, sizes, mono)
    expect(fit).toMatchObject({ size: 40, shown: 2, truncated: false })
    expect(fit.lines).toEqual([['Amen.'], ['Alleluja.']])
  })

  it('shrinks the type before it leaves a sentence out', () => {
    const sentences = Array.from({ length: 5 }, () => 'Panie zmiłuj się nad nami')
    const fit = fitSentences(sentences, { width: 300, height: 400 }, sizes, mono)
    expect(fit.size).toBeLessThan(40)
    expect(fit.truncated).toBe(false)
    expect(fit.height).toBeLessThanOrEqual(400)
  })

  it('at the smallest size shows the sentences that fit and says the rest is left out', () => {
    const sentences = Array.from({ length: 40 }, (_, i) => `Zdanie numer ${i} tej długiej modlitwy`)
    const fit = fitSentences(sentences, { width: 300, height: 300 }, sizes, mono)
    expect(fit).toMatchObject({ size: 20, truncated: true })
    expect(fit.shown).toBeGreaterThan(0)
    expect(fit.shown).toBeLessThan(40)
    expect(fit.lines).toHaveLength(fit.shown)
    expect(fit.height).toBeLessThanOrEqual(300)
  })

  it('always shows the first sentence, however long', () => {
    const fit = fitSentences(['słowo '.repeat(80)], { width: 100, height: 50 }, sizes, mono)
    expect(fit.shown).toBe(1)
  })
})

describe('prayerTimeline', () => {
  const words = (count: number) => Array.from({ length: count }, () => 'słowo').join(' ')

  it('opens with the title, gives each sentence time by its length, and ends with the address', () => {
    const { scenes, duration, truncated } = prayerTimeline([words(3), words(12), words(40)])
    expect(scenes.map((scene) => scene.kind)).toEqual(['title', 'sentence', 'sentence', 'sentence', 'end'])
    const [, short, medium, long] = scenes
    expect(short?.duration).toBe(3)
    expect(medium?.duration).toBeGreaterThan(3)
    expect(long?.duration).toBe(8)
    expect(truncated).toBe(false)
    expect(duration).toBeCloseTo(scenes.reduce((sum, scene) => sum + scene.duration, 0))
    for (let i = 1; i < scenes.length; i++) expect(scenes[i]!.start).toBeCloseTo(scenes[i - 1]!.start + scenes[i - 1]!.duration)
  })

  it('stops within the limit and says the rest is in Teleo', () => {
    const { scenes, duration, truncated } = prayerTimeline(Array.from({ length: 30 }, () => words(15)), { maxSeconds: 60 })
    expect(truncated).toBe(true)
    expect(duration).toBeLessThanOrEqual(60)
    expect(scenes.at(-2)?.kind).toBe('more')
    expect(scenes.at(-1)?.kind).toBe('end')
  })

  it('finds the scene at a moment, and the last one after the end', () => {
    const timeline = prayerTimeline([words(3)])
    expect(sceneAt(timeline, 0)?.kind).toBe('title')
    expect(sceneAt(timeline, timeline.scenes[1]!.start + 0.1)?.kind).toBe('sentence')
    expect(sceneAt(timeline, timeline.duration + 5)?.kind).toBe('end')
  })

  it('lights the words of a sentence one by one at a speaking pace, all of them before it leaves', () => {
    const scene = prayerTimeline([words(10)]).scenes[1]!
    expect(litWords(scene, scene.start)).toBe(0)
    const halfway = litWords(scene, scene.start + scene.duration / 2)
    expect(halfway).toBeGreaterThan(0)
    expect(halfway).toBeLessThan(10)
    expect(litWords(scene, scene.start + scene.duration - 0.5)).toBe(10)
  })

  it('fades a scene in and out', () => {
    const scene = prayerTimeline([words(10)]).scenes[1]!
    expect(sceneOpacity(scene, scene.start)).toBe(0)
    expect(sceneOpacity(scene, scene.start + scene.duration / 2)).toBe(1)
    expect(sceneOpacity(scene, scene.start + scene.duration)).toBe(0)
  })

  it('shows the cover at once: the first scene does not fade in', () => {
    const title = prayerTimeline([words(3)]).scenes[0]!
    expect(sceneOpacity(title, 0, { fadeIn: false })).toBe(1)
    expect(sceneOpacity(title, title.duration, { fadeIn: false })).toBe(0)
  })
})

describe('promoTimeline (DECISIONS #151)', () => {
  it('introduces Teleo, shows a sentence lit as it is said, lists what it offers, ends with the address', () => {
    const timeline = promoTimeline(9)
    expect(timeline.scenes.map((scene) => scene.kind)).toEqual(['intro', 'demo', 'points', 'end'])
    expect(timeline.scenes[1]).toMatchObject({ words: 9 })
    expect(timeline.duration).toBeGreaterThanOrEqual(12)
    expect(timeline.duration).toBeLessThanOrEqual(20)
    const demo = timeline.scenes[1]!
    expect(litWords(demo, demo.start + demo.duration - 0.5)).toBe(9)
  })
})
