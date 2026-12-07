import {
  fitSentences,
  litWords,
  sceneAt,
  sceneOpacity,
  wrapLines,
  type MediaFormat,
  type Scene,
  type Timeline,
  type TypeScale,
} from '@/domain/share/media'
import { giltRule, INK, paintFoot, paintGround, paintMark, printedAddress, safeArea, SANS, SERIF, SMALL_CAPS, unit } from './paint'

/** A prayer as drawn for the networks (DECISIONS #150). */
export interface PrayerArt {
  /** Above the title: what it is ("Prayer", "Affirmation"). */
  rubric: string
  title: string
  sentences: string[]
  /** After the last sentence shown when some are left out: "The whole prayer is in Teleo". */
  more: string
  /** Under the mark at the foot: "Pray it aloud with Teleo". */
  invite: string
  /** The film's last words, over the address: "Pray aloud. Teleo listens." */
  closing: string
  /** The app's address, printed at the foot (never the prayer's own long link). */
  url: string
}

type Ctx = CanvasRenderingContext2D

const titleFont = (size: number) => `600 ${size}px ${SERIF}`
const bodyFont = (size: number) => `500 ${size}px ${SERIF}`
const measureWith = (ctx: Ctx, font: (size: number) => string) => (text: string, size: number) => {
  ctx.font = font(size)
  return ctx.measureText(text).width
}

/** The rubric and title block, centred on `cx` from `top`; returns where it ends. */
function paintHeading(ctx: Ctx, format: MediaFormat, art: PrayerArt, top: number, maxTitle: number, minTitle: number): number {
  const u = unit(format)
  const cx = format.width / 2
  const width = format.width - 240 * u
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = INK.goldInk
  ctx.font = `700 ${Math.round(30 * u)}px ${SMALL_CAPS}`
  ctx.fillText(art.rubric.toLowerCase(), cx, top + 30 * u, width)
  const scale: TypeScale = { max: maxTitle, min: minTitle, step: 4 * u, lineHeight: 1.12, gap: 0 }
  const fit = fitSentences([art.title], { width, height: maxTitle * 1.12 * 3 }, scale, measureWith(ctx, titleFont))
  const lines = (fit.lines[0] ?? []).slice(0, 3)
  ctx.fillStyle = INK.umber
  ctx.font = titleFont(fit.size)
  let y = top + 30 * u + 26 * u
  for (const line of lines) {
    y += fit.size * 1.12
    ctx.fillText(line, cx, y - fit.size * 0.22, width)
  }
  y += 26 * u
  giltRule(ctx, cx, y, 300 * u, 2 * u)
  return y + 2 * u
}

/** A picture of the prayer: the title, the sentences that fit, the foot. */
export function paintPrayerImage(ctx: Ctx, format: MediaFormat, art: PrayerArt) {
  const u = unit(format)
  const cx = format.width / 2
  const wide = format.width > format.height
  paintGround(ctx, format)
  const footTop = paintFoot(ctx, format, art.invite, art.url)
  const headEnd = paintHeading(ctx, format, art, (wide ? 96 : 130) * u + safeArea(format).top, (wide ? 66 : 76) * u, 44 * u)

  const box = { width: format.width - 260 * u, height: footTop - headEnd - 90 * u }
  const scale: TypeScale = { max: (wide ? 46 : 58) * u, min: 28 * u, step: 2 * u, lineHeight: 1.32, gap: 0.55 }
  const measure = measureWith(ctx, bodyFont)
  let fit = fitSentences(art.sentences, box, scale, measure)
  const moreHeight = scale.min * 1.32 * 2.2
  if (fit.truncated) fit = fitSentences(art.sentences, { ...box, height: box.height - moreHeight }, scale, measure)
  const blockHeight = fit.height + (fit.truncated ? moreHeight : 0)
  let y = headEnd + 45 * u + Math.max(0, (box.height - blockHeight) / 2)

  ctx.textAlign = 'center'
  ctx.fillStyle = INK.umber
  ctx.font = bodyFont(fit.size)
  for (const lines of fit.lines) {
    for (const line of lines) {
      y += fit.size * 1.32
      ctx.fillText(line, cx, y - fit.size * 0.3, box.width + 40 * u)
    }
    y += fit.size * 0.55
  }
  if (fit.truncated) {
    ctx.fillStyle = INK.goldInk
    ctx.font = `italic 500 ${Math.round(scale.min * 1.1)}px ${SERIF}`
    y += scale.min * 1.32
    ctx.fillText('…', cx, y - scale.min * 0.3)
    y += scale.min * 1.32
    ctx.fillText(art.more, cx, y - scale.min * 0.3, box.width)
  }
}

interface WordBox {
  text: string
  x: number
  y: number
}

interface SentenceLayout {
  size: number
  words: WordBox[]
}

/** Where each word of a sentence goes in the film's middle box (centred lines). */
function layoutSentence(ctx: Ctx, sentence: string, box: { top: number; width: number; height: number; cx: number }, u: number): SentenceLayout {
  const scale: TypeScale = { max: 84 * u, min: 40 * u, step: 4 * u, lineHeight: 1.3, gap: 0 }
  const measure = measureWith(ctx, bodyFont)
  const fit = fitSentences([sentence], box, scale, measure)
  const lines = fit.lines[0] ?? []
  ctx.font = bodyFont(fit.size)
  const space = ctx.measureText(' ').width
  const words: WordBox[] = []
  let y = box.top + (box.height - fit.height) / 2
  for (const line of lines) {
    y += fit.size * 1.3
    const parts = line.split(' ')
    const widths = parts.map((part) => ctx.measureText(part).width)
    const lineWidth = widths.reduce((sum, w) => sum + w, 0) + space * (parts.length - 1)
    let x = box.cx - lineWidth / 2
    parts.forEach((part, i) => {
      words.push({ text: part, x, y: y - fit.size * 0.3 })
      x += (widths[i] ?? 0) + space
    })
  }
  return { size: fit.size, words }
}

/** Draws the film of a prayer at one moment; `cache` keeps each sentence's layout between frames. */
export function paintPrayerFrame(ctx: Ctx, format: MediaFormat, art: PrayerArt, timeline: Timeline, time: number, cache: Map<number, SentenceLayout>) {
  const u = unit(format)
  const cx = format.width / 2
  const scene = sceneAt(timeline, time)
  paintGround(ctx, format)
  if (!scene) return
  // The first frame is the film's cover: it does not fade in.
  const opacity = sceneOpacity(scene, time, { fadeIn: scene.start > 0 })

  if (scene.kind === 'end') {
    paintClosing(ctx, format, art, opacity)
    return
  }
  const footTop = paintFoot(ctx, format, art.invite, art.url)
  if (scene.kind === 'title') {
    ctx.globalAlpha = opacity
    const top = (format.height - 420 * u) / 2 - 60 * u
    paintHeading(ctx, format, art, top, 96 * u, 52 * u)
    ctx.globalAlpha = 1
    return
  }

  // The prayer's name stays at the top while its sentences pass, over a gilt bar of how far the prayer has come.
  const top = safeArea(format).top
  ctx.textAlign = 'center'
  ctx.fillStyle = INK.goldInk
  ctx.font = `700 ${Math.round(28 * u)}px ${SMALL_CAPS}`
  ctx.fillText(art.rubric.toLowerCase(), cx, top + 150 * u, format.width - 240 * u)
  ctx.fillStyle = INK.soft
  ctx.font = `600 ${Math.round(40 * u)}px ${SERIF}`
  ctx.fillText(art.title, cx, top + 204 * u, format.width - 240 * u)
  paintProgress(ctx, cx, top + 232 * u, 320 * u, 6 * u, scene.kind === 'more' ? 1 : ((scene.index ?? 0) + 1) / Math.max(1, art.sentences.length))

  const box = { top: top + 270 * u, width: format.width - 240 * u, height: footTop - top - 310 * u, cx }
  ctx.globalAlpha = opacity
  if (scene.kind === 'more') {
    ctx.fillStyle = INK.goldInk
    ctx.font = `italic 500 ${Math.round(56 * u)}px ${SERIF}`
    const lines = wrapLines(art.more, box.width, (text) => ctx.measureText(text).width)
    let y = box.top + box.height / 2 - (lines.length * 70 * u) / 2
    ctx.fillText('…', cx, y)
    for (const line of lines) {
      y += 70 * u
      ctx.fillText(line, cx, y)
    }
  } else {
    paintSentence(ctx, art, scene, time, box, cache, u)
  }
  ctx.globalAlpha = 1
}

function paintSentence(
  ctx: Ctx,
  art: PrayerArt,
  scene: Scene,
  time: number,
  box: { top: number; width: number; height: number; cx: number },
  cache: Map<number, SentenceLayout>,
  u: number,
) {
  const index = scene.index ?? 0
  let layout = cache.get(index)
  if (!layout) {
    layout = layoutSentence(ctx, art.sentences[index] ?? '', box, u)
    cache.set(index, layout)
  }
  // Words light up as they would be said: said ones in umber, the one being said in gold, the rest faint.
  const lit = litWords(scene, time)
  ctx.textAlign = 'left'
  ctx.font = bodyFont(layout.size)
  layout.words.forEach((word, i) => {
    ctx.fillStyle = i < lit - 1 || lit === layout.words.length ? INK.umber : i === lit - 1 ? INK.goldInk : INK.faint
    ctx.fillText(word.text, word.x, word.y)
  })
  ctx.textAlign = 'center'
}

/** A thin gilt bar, `share` of it filled. */
function paintProgress(ctx: Ctx, cx: number, y: number, width: number, height: number, share: number) {
  ctx.fillStyle = INK.goldSoft
  ctx.beginPath()
  ctx.roundRect(cx - width / 2, y, width, height, height / 2)
  ctx.fill()
  ctx.fillStyle = INK.gold
  ctx.beginPath()
  ctx.roundRect(cx - width / 2, y, Math.max(height, width * Math.min(1, share)), height, height / 2)
  ctx.fill()
}

/** The last scene: the mark, the closing words, the address large. */
function paintClosing(ctx: Ctx, format: MediaFormat, art: PrayerArt, opacity: number) {
  const u = unit(format)
  const cx = format.width / 2
  const middle = format.height / 2
  ctx.globalAlpha = opacity
  paintMark(ctx, cx, middle - 300 * u, 150 * u)
  ctx.textAlign = 'center'
  ctx.fillStyle = INK.lapis
  ctx.font = `700 ${Math.round(64 * u)}px ${SMALL_CAPS}`
  ctx.fillText('teleo', cx, middle - 70 * u)
  giltRule(ctx, cx, middle - 30 * u, 240 * u, 2 * u)
  ctx.fillStyle = INK.umber
  ctx.font = `italic 500 ${Math.round(50 * u)}px ${SERIF}`
  const lines = wrapLines(art.closing, format.width - 240 * u, (text) => ctx.measureText(text).width)
  let y = middle + 40 * u
  for (const line of lines) {
    ctx.fillText(line, cx, y)
    y += 62 * u
  }
  ctx.fillStyle = INK.goldInk
  ctx.font = `600 ${Math.round(40 * u)}px ${SANS}`
  ctx.fillText(printedAddress(art.url), cx, y + 50 * u, format.width - 200 * u)
  ctx.globalAlpha = 1
}
