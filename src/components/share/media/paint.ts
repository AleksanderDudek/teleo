import type { MediaFormat } from '@/domain/share/media'

/*
 * The "gilded icon" on a canvas: fixed pigments (a shared picture has no theme), the light palette of the design
 * system, its type faces. Used by the result card and by the pictures and films for the networks (DECISIONS #150).
 */

export const INK = {
  vellum: '#f4ecda',
  ivory: '#fbf6ea',
  umber: '#231a14',
  soft: '#54463a',
  faint: '#a8977f',
  gold: '#b8862a',
  goldInk: '#7a5410',
  goldSoft: '#f1dfae',
  lapis: '#1f3b8c',
  night: '#0d1128',
} as const

export const SERIF = '"Alegreya Variable", Alegreya, Georgia, serif'
export const SANS = '"Instrument Sans Variable", "Instrument Sans", system-ui, sans-serif'
export const SMALL_CAPS = '"Alegreya SC", "Alegreya Variable", Georgia, serif'

/** fillText draws with a fallback face until the face is loaded: ask for the exact faces used. */
export async function fontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  await Promise.allSettled([
    document.fonts.load(`600 64px ${SERIF}`),
    document.fonts.load(`500 48px ${SERIF}`),
    document.fonts.load(`italic 500 34px ${SERIF}`),
    document.fonts.load(`700 30px ${SMALL_CAPS}`),
    document.fonts.load(`600 72px ${SANS}`),
    document.fonts.load(`500 26px ${SANS}`),
  ])
  await document.fonts.ready
}

export function loadSvg(markup: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('svg'))
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
  })
}

/** Makes an inline SVG element a standalone file (namespace, fixed size). */
export function standaloneSvg(svg: SVGSVGElement, width: number): string {
  const clone = svg.cloneNode(true) as SVGSVGElement
  const [, , vw = 200, vh = 220] = (svg.getAttribute('viewBox') ?? '0 0 200 220').split(/\s+/).map(Number)
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('width', String(width))
  clone.setAttribute('height', String(Math.round((width * vh) / vw)))
  clone.removeAttribute('style')
  return new XMLSerializer().serializeToString(clone)
}

/** The shorter side: margins and type grow with it, so every format keeps the same proportions. */
export const unit = (format: MediaFormat) => Math.min(format.width, format.height) / 1080

/**
 * Room the networks cover on an upright (9:16) picture or film: their progress bars and name at the top, the caption,
 * reply box and buttons at the bottom. Nothing that matters is put there; elsewhere nothing is covered.
 */
export function safeArea(format: MediaFormat): { top: number; bottom: number } {
  const u = unit(format)
  return format.height / format.width >= 1.7 ? { top: 160 * u, bottom: 240 * u } : { top: 0, bottom: 0 }
}

/** Vellum, a warm light-pool near the top and the gilded double rule inside the edge. */
export function paintGround(ctx: CanvasRenderingContext2D, format: MediaFormat) {
  const { width, height } = format
  const u = unit(format)
  ctx.fillStyle = INK.vellum
  ctx.fillRect(0, 0, width, height)
  const glow = ctx.createRadialGradient(width / 2, height * 0.28, 40 * u, width / 2, height * 0.28, Math.max(width, height) * 0.55)
  glow.addColorStop(0, 'rgba(241, 223, 174, 0.95)')
  glow.addColorStop(1, 'rgba(244, 236, 218, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)
  const outer = 44 * u
  const inner = 60 * u
  ctx.strokeStyle = INK.gold
  ctx.lineWidth = 4 * u
  ctx.strokeRect(outer, outer, width - 2 * outer, height - 2 * outer)
  ctx.globalAlpha = 0.55
  ctx.lineWidth = 1.5 * u
  ctx.strokeRect(inner, inner, width - 2 * inner, height - 2 * inner)
  ctx.globalAlpha = 1
}

/** A gold hairline fading out at both ends, centred on `cx`. */
export function giltRule(ctx: CanvasRenderingContext2D, cx: number, y: number, half: number, thickness = 2) {
  const rule = ctx.createLinearGradient(cx - half, 0, cx + half, 0)
  rule.addColorStop(0, 'rgba(184, 134, 42, 0)')
  rule.addColorStop(0.2, INK.gold)
  rule.addColorStop(0.8, INK.gold)
  rule.addColorStop(1, 'rgba(184, 134, 42, 0)')
  const alpha = ctx.globalAlpha
  ctx.fillStyle = rule
  ctx.globalAlpha = alpha * 0.7
  ctx.fillRect(cx - half, y, half * 2, thickness)
  ctx.globalAlpha = alpha
}

/** Teleo's mark (a sprout over the ground line, `TeleoMark`), drawn `size` px tall centred on `cx`, top at `y`. */
export function paintMark(ctx: CanvasRenderingContext2D, cx: number, y: number, size: number, color: string = INK.lapis) {
  const scale = size / 48
  ctx.save()
  ctx.translate(cx - size / 2, y)
  ctx.scale(scale, scale)
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineCap = 'round'
  ctx.lineWidth = 2.4
  ctx.stroke(new Path2D('M24 38 C24 32 23.6 27 24 21'))
  ctx.fill(new Path2D('M23.8 27 C19 27 14.6 24.4 13.4 19.2 C18.6 18.3 23 20.9 23.8 27Z'))
  ctx.fill(new Path2D('M24.2 22.8 C24.6 16.5 28.8 12.3 35 12 C35 18.3 30.8 22.5 24.2 22.8Z'))
  ctx.lineWidth = 1.8
  ctx.stroke(new Path2D('M15.5 38.2 Q24 35.8 32.5 38.2'))
  ctx.restore()
}

/** The address as printed: no scheme, no trailing slash. */
export const printedAddress = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '')

/**
 * The foot of every picture and film: a gilt rule, the mark, an invitation in italics and the address.
 * Returns the y where the foot begins (content above it).
 */
export function paintFoot(ctx: CanvasRenderingContext2D, format: MediaFormat, invite: string, url: string): number {
  const { width, height } = format
  const u = unit(format)
  const cx = width / 2
  const addressY = height - 96 * u - safeArea(format).bottom
  const inviteY = addressY - 48 * u
  const markSize = 54 * u
  const markY = inviteY - 44 * u - markSize
  const ruleY = markY - 22 * u
  giltRule(ctx, cx, ruleY, 220 * u, 2 * u)
  paintMark(ctx, cx, markY, markSize)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = INK.goldInk
  ctx.font = `italic 500 ${Math.round(38 * u)}px ${SERIF}`
  ctx.fillText(invite, cx, inviteY, width - 220 * u)
  ctx.fillStyle = INK.soft
  ctx.font = `600 ${Math.round(28 * u)}px ${SANS}`
  ctx.fillText(printedAddress(url), cx, addressY, width - 220 * u)
  return ruleY
}

/** A canvas of a format, with its 2D context. */
export function canvasOf(format: MediaFormat): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = format.width
  canvas.height = format.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  return { canvas, ctx }
}

export function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('png'))), 'image/png'))
}
