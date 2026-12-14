import { litWords, sceneAt, sceneOpacity, wrapLines, type MediaFormat, type Timeline } from '@/domain/share/media'
import { giltRule, INK, paintFoot, paintGround, paintMark, printedAddress, safeArea, SANS, SERIF, SMALL_CAPS, unit } from './paint'

/** The app's own picture and film (DECISIONS #151), in the language of the interface. */
export interface PromoArt {
  /** "Pray aloud" */
  headline: string
  /** "Teleo listens and checks every sentence of your prayer." */
  lead: string
  /** A sentence of a well-known prayer, lit word by word in the film. */
  demo: string
  /** Over the demo sentence: "Every word you say lights up". */
  demoCaption: string
  /** Three short lines: free, private, the library. */
  points: string[]
  /** At the foot: "Send it to your friends". */
  invite: string
  url: string
  /** The Guardian, drawn from the page's own SVG (fixed pigments). */
  guardian?: HTMLImageElement | null
}

type Ctx = CanvasRenderingContext2D

function paintLines(ctx: Ctx, text: string, cx: number, top: number, width: number, lineHeight: number): number {
  let y = top
  for (const line of wrapLines(text, width, (part) => ctx.measureText(part).width)) {
    y += lineHeight
    ctx.fillText(line, cx, y, width)
  }
  return y
}

function paintGuardian(ctx: Ctx, art: PromoArt, cx: number, top: number, height: number) {
  const figure = art.guardian
  if (!figure || !figure.width) return
  const width = (figure.width / figure.height) * height
  ctx.drawImage(figure, cx - width / 2, top, width, height)
}

/** The points, one per line, each after a small gilt diamond; the last one shown may be fading in. */
function paintPoints(ctx: Ctx, points: readonly string[], cx: number, top: number, width: number, size: number, shown = points.length, fade = 1): number {
  ctx.font = `500 ${Math.round(size)}px ${SANS}`
  const mark = size * 0.42
  const gap = size * 0.55
  const base = ctx.globalAlpha
  let y = top
  points.slice(0, shown).forEach((point, i) => {
    y += size * 1.7
    ctx.globalAlpha = base * (i === shown - 1 ? fade : 1)
    const textWidth = Math.min(ctx.measureText(point).width, width - mark - gap)
    const x = cx - (mark + gap + textWidth) / 2
    ctx.fillStyle = INK.gold
    ctx.beginPath()
    const my = y - size * 0.34
    ctx.moveTo(x + mark / 2, my - mark / 2)
    ctx.lineTo(x + mark, my)
    ctx.lineTo(x + mark / 2, my + mark / 2)
    ctx.lineTo(x, my)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = INK.umber
    ctx.textAlign = 'left'
    ctx.fillText(point, x + mark + gap, y, width - mark - gap)
    ctx.textAlign = 'center'
  })
  ctx.globalAlpha = base
  return y
}

/** A picture of Teleo: the Guardian, what Teleo is for, what it offers, the address. Any size, the link preview too. */
export function paintPromoImage(ctx: Ctx, format: MediaFormat, art: PromoArt) {
  const u = unit(format)
  paintGround(ctx, format)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  if (format.width > format.height * 1.2) {
    paintWidePromo(ctx, format, art, u)
    return
  }
  const cx = format.width / 2
  const width = format.width - 240 * u
  const footTop = paintFoot(ctx, format, art.invite, art.url)
  const top = (format.height / format.width > 1.5 ? 140 : 96) * u + safeArea(format).top
  const available = footTop - 40 * u - top

  // Heights first: the Guardian takes what the words leave, and gives way before the points do.
  const linesOf = (text: string, font: string) => {
    ctx.font = font
    return wrapLines(text, width, (part) => ctx.measureText(part).width).length
  }
  const headlineFont = `600 ${Math.round(92 * u)}px ${SERIF}`
  const leadFont = `italic 500 ${Math.round(40 * u)}px ${SERIF}`
  const words = 24 * u + 34 * u + 30 * u + linesOf(art.headline, headlineFont) * 96 * u + 16 * u + linesOf(art.lead, leadFont) * 52 * u + 30 * u
  const points = art.points.length * 34 * u * 1.7 + 10 * u
  const maxFigure = 560 * u
  const minFigure = 170 * u
  const withPoints = available - words - points >= minFigure
  const figure = art.guardian ? Math.min(maxFigure, available - words - (withPoints ? points : 0)) : 0
  const total = figure + words + (withPoints ? points : 0)
  let y = top + Math.max(0, (available - total) / 2)

  paintGuardian(ctx, art, cx, y, figure)
  y += figure + 24 * u
  ctx.fillStyle = INK.goldInk
  ctx.font = `700 ${Math.round(34 * u)}px ${SMALL_CAPS}`
  ctx.fillText('teleo', cx, y + 34 * u)
  ctx.fillStyle = INK.umber
  ctx.font = headlineFont
  y = paintLines(ctx, art.headline, cx, y + 34 * u + 30 * u - 96 * u * 0.2, width, 96 * u)
  ctx.fillStyle = INK.soft
  ctx.font = leadFont
  y = paintLines(ctx, art.lead, cx, y + 16 * u, width, 52 * u)
  if (withPoints) {
    giltRule(ctx, cx, y + 26 * u, 200 * u, 2 * u)
    paintPoints(ctx, art.points, cx, y + 30 * u, width, 34 * u)
  }
}

/** Wide pictures (16:9, the link preview): the Guardian on the left, the words on the right. */
function paintWidePromo(ctx: Ctx, format: MediaFormat, art: PromoArt, u: number) {
  const figureHeight = format.height - 220 * u
  paintGuardian(ctx, art, format.width * 0.26, 110 * u, figureHeight)
  const cx = format.width * 0.62
  const width = format.width * 0.6
  ctx.textAlign = 'center'
  ctx.fillStyle = INK.goldInk
  ctx.font = `700 ${Math.round(34 * u)}px ${SMALL_CAPS}`
  ctx.fillText('teleo', cx, 170 * u)
  ctx.fillStyle = INK.umber
  ctx.font = `600 ${Math.round(92 * u)}px ${SERIF}`
  let y = paintLines(ctx, art.headline, cx, 180 * u, width, 96 * u)
  ctx.fillStyle = INK.soft
  ctx.font = `italic 500 ${Math.round(40 * u)}px ${SERIF}`
  y = paintLines(ctx, art.lead, cx, y + 16 * u, width, 52 * u)
  giltRule(ctx, cx, y + 30 * u, 200 * u, 2 * u)
  y = paintPoints(ctx, art.points, cx, y + 30 * u, width, 32 * u)
  ctx.fillStyle = INK.goldInk
  ctx.font = `600 ${Math.round(32 * u)}px ${SANS}`
  ctx.fillText(printedAddress(art.url), cx, Math.min(format.height - 90 * u, y + 90 * u), width)
}

/** The app's film at one moment. */
/** The Guardian rises for this long; each point follows the last after `POINT_EVERY` and fades in over `POINT_FADE`. */
const RISE = 1.2
const POINT_EVERY = 1.1
const POINT_FADE = 0.4

const pointsShown = (local: number, points: number) => Math.min(points, Math.floor(local / POINT_EVERY) + 1)

/**
 * What the app's film shows at `time` (DECISIONS #166), mirroring `paintPromoFrame`: the rising Guardian and the
 * breathing microphone move all the time; the points and the close are still between their fades.
 */
export function promoFrameKey(timeline: Timeline, points: number, time: number): string {
  const scene = sceneAt(timeline, time)
  if (!scene) return 'none'
  const local = time - scene.start
  const at = `${timeline.scenes.indexOf(scene)}:${Math.round(sceneOpacity(scene, time, { fadeIn: scene.start > 0 }) * 1000)}`
  if (scene.kind === 'demo' || (scene.kind === 'intro' && local < RISE)) return `${at}:${time}`
  if (scene.kind === 'points') {
    const shown = pointsShown(local, points)
    return `${at}:${shown}:${Math.round(Math.min(1, (local - (shown - 1) * POINT_EVERY) / POINT_FADE) * 1000)}`
  }
  return at
}

export function paintPromoFrame(ctx: Ctx, format: MediaFormat, art: PromoArt, timeline: Timeline, time: number) {
  const u = unit(format)
  const cx = format.width / 2
  const scene = sceneAt(timeline, time)
  paintGround(ctx, format)
  if (!scene) return
  const opacity = sceneOpacity(scene, time, { fadeIn: scene.start > 0 })
  const local = time - scene.start
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'

  if (scene.kind === 'end') {
    ctx.globalAlpha = opacity
    const middle = format.height / 2
    paintMark(ctx, cx, middle - 320 * u, 150 * u)
    ctx.fillStyle = INK.lapis
    ctx.font = `700 ${Math.round(64 * u)}px ${SMALL_CAPS}`
    ctx.fillText('teleo', cx, middle - 90 * u)
    giltRule(ctx, cx, middle - 50 * u, 240 * u, 2 * u)
    ctx.fillStyle = INK.umber
    ctx.font = `italic 500 ${Math.round(52 * u)}px ${SERIF}`
    const y = paintLines(ctx, art.invite, cx, middle - 20 * u, format.width - 240 * u, 64 * u)
    ctx.fillStyle = INK.goldInk
    ctx.font = `600 ${Math.round(42 * u)}px ${SANS}`
    ctx.fillText(printedAddress(art.url), cx, y + 90 * u, format.width - 200 * u)
    ctx.globalAlpha = 1
    return
  }

  const footTop = paintFoot(ctx, format, art.invite, art.url)
  const tall = format.height / format.width > 1.5
  const safeTop = safeArea(format).top
  ctx.globalAlpha = opacity
  if (scene.kind === 'intro') {
    // The Guardian rises into place while the title appears.
    const rise = (1 - Math.min(1, local / RISE)) * 40 * u
    const figureHeight = (tall ? 560 : 400) * u
    paintGuardian(ctx, art, cx, 120 * u + safeTop + rise, figureHeight)
    let y = 120 * u + safeTop + figureHeight + 40 * u
    ctx.fillStyle = INK.goldInk
    ctx.font = `700 ${Math.round(36 * u)}px ${SMALL_CAPS}`
    ctx.fillText('teleo', cx, y + 36 * u)
    ctx.fillStyle = INK.umber
    ctx.font = `600 ${Math.round(104 * u)}px ${SERIF}`
    y = paintLines(ctx, art.headline, cx, y + 44 * u, format.width - 200 * u, 108 * u)
  } else if (scene.kind === 'demo') {
    ctx.fillStyle = INK.goldInk
    ctx.font = `italic 500 ${Math.round(44 * u)}px ${SERIF}`
    const top = (tall ? 260 : 200) * u + safeTop
    paintLines(ctx, art.demoCaption, cx, top, format.width - 240 * u, 56 * u)
    paintDemo(ctx, art.demo, litWords(scene, time), cx, top + 120 * u, format.width - 220 * u, u)
    // The microphone's halo, breathing as Teleo listens.
    const pulse = 0.5 + 0.5 * Math.sin(local * Math.PI * 1.6)
    const haloY = Math.min(footTop - 120 * u, top + (tall ? 760 : 600) * u)
    ctx.strokeStyle = INK.gold
    ctx.globalAlpha = opacity * (0.35 + 0.35 * pulse)
    ctx.lineWidth = 6 * u
    ctx.beginPath()
    ctx.arc(cx, haloY, (58 + 16 * pulse) * u, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = opacity
    ctx.fillStyle = INK.lapis
    ctx.beginPath()
    ctx.arc(cx, haloY, 48 * u, 0, Math.PI * 2)
    ctx.fill()
    paintMicrophone(ctx, cx, haloY, 40 * u)
  } else {
    // The whole block (headline, rule, every point) is centred in the free room, so it stays put as points appear.
    ctx.fillStyle = INK.umber
    ctx.font = `600 ${Math.round(80 * u)}px ${SERIF}`
    const width = format.width - 220 * u
    const headlineHeight = wrapLines(art.headline, width, (part) => ctx.measureText(part).width).length * 88 * u
    const blockHeight = headlineHeight + 60 * u + art.points.length * 46 * u * 1.7
    const room = footTop - safeTop
    const y = paintLines(ctx, art.headline, cx, safeTop + Math.max(80 * u, (room - blockHeight) / 2 - 20 * u), width, 88 * u)
    giltRule(ctx, cx, y + 40 * u, 220 * u, 2 * u)
    const shown = pointsShown(local, art.points.length)
    const fade = Math.min(1, (local - (shown - 1) * POINT_EVERY) / POINT_FADE)
    paintPoints(ctx, art.points, cx, y + 60 * u, width, 46 * u, shown, fade)
  }
  ctx.globalAlpha = 1
}

/** The demo sentence, its first `lit` words said (umber), the one being said gold, the rest faint. */
function paintDemo(ctx: Ctx, sentence: string, lit: number, cx: number, top: number, width: number, u: number) {
  const size = 76 * u
  ctx.font = `500 ${Math.round(size)}px ${SERIF}`
  const space = ctx.measureText(' ').width
  const lines = wrapLines(sentence, width, (text) => ctx.measureText(text).width)
  let index = 0
  let y = top
  ctx.textAlign = 'left'
  for (const line of lines) {
    y += size * 1.3
    const words = line.split(' ')
    const widths = words.map((word) => ctx.measureText(word).width)
    let x = cx - (widths.reduce((sum, w) => sum + w, 0) + space * (words.length - 1)) / 2
    words.forEach((word, i) => {
      const total = sentence.split(/\s+/u).length
      ctx.fillStyle = index < lit - 1 || lit === total ? INK.umber : index === lit - 1 ? INK.goldInk : INK.faint
      ctx.fillText(word, x, y)
      x += (widths[i] ?? 0) + space
      index++
    })
  }
  ctx.textAlign = 'center'
}

/** A plain microphone (capsule and stand) in ivory, centred on (cx, cy). */
function paintMicrophone(ctx: Ctx, cx: number, cy: number, size: number) {
  ctx.save()
  ctx.strokeStyle = INK.ivory
  ctx.fillStyle = INK.ivory
  ctx.lineWidth = size * 0.1
  ctx.lineCap = 'round'
  const w = size * 0.36
  const h = size * 0.56
  ctx.beginPath()
  ctx.roundRect(cx - w / 2, cy - size * 0.5, w, h, w / 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(cx, cy - size * 0.05, size * 0.34, 0.1 * Math.PI, 0.9 * Math.PI)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(cx, cy + size * 0.3)
  ctx.lineTo(cx, cy + size * 0.48)
  ctx.stroke()
  ctx.restore()
}
