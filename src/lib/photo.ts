import { COVER_EDGE, fitWithin, PHOTO_DATA_MAX, PHOTO_EDGE } from '@/domain/intention/rules'

/*
 * A photograph is optimised before it is kept (DECISIONS #189): turned upright, fitted within 1280 px, written as WebP
 * (JPEG where the browser cannot write WebP, as Safari) — a phone's 4 MB picture becomes about 150 kB. Nothing leaves
 * the device: the canvas does the work.
 */

export interface OptimisedPhoto {
  data: string
  thumb: string
  width: number
  height: number
}

interface Decoded {
  source: CanvasImageSource
  width: number
  height: number
  close: () => void
}

async function decode(file: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === 'function') {
    try {
      // Upright, as the camera held it.
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
    } catch {
      // Older engines refuse the options, or the format: the element below may still read it.
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.decoding = 'async'
    image.src = url
    await image.decode()
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, close: () => URL.revokeObjectURL(url) }
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  }
}

function draw(decoded: Decoded, edge: number): HTMLCanvasElement {
  const { width, height } = fitWithin(decoded.width, decoded.height, edge)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No canvas')
  // JPEG has no transparency: a cut-out picture gets paper, not black.
  context.fillStyle = '#fff'
  context.fillRect(0, 0, width, height)
  context.imageSmoothingQuality = 'high'
  context.drawImage(decoded.source, 0, 0, width, height)
  return canvas
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> => new Promise((resolve) => canvas.toBlob(resolve, type, quality))

const toDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('Unreadable picture'))
    reader.readAsDataURL(blob)
  })

async function encode(canvas: HTMLCanvasElement, quality: number): Promise<string> {
  const webp = await toBlob(canvas, 'image/webp', quality)
  // A browser that cannot write WebP answers with a PNG.
  const blob = webp?.type === 'image/webp' ? webp : await toBlob(canvas, 'image/jpeg', quality)
  if (!blob || (blob.type !== 'image/webp' && blob.type !== 'image/jpeg')) throw new Error('This picture cannot be written')
  return toDataUrl(blob)
}

/** Each next try is lighter: a picture that stays too heavy is refused. */
const TRIES = [
  { edge: PHOTO_EDGE, quality: 0.8 },
  { edge: PHOTO_EDGE, quality: 0.6 },
  { edge: 960, quality: 0.6 },
] as const

export async function optimisePhoto(file: Blob): Promise<OptimisedPhoto> {
  const decoded = await decode(file)
  try {
    if (!(decoded.width > 0 && decoded.height > 0)) throw new Error('Empty picture')
    for (const { edge, quality } of TRIES) {
      const canvas = draw(decoded, edge)
      const data = await encode(canvas, quality)
      if (data.length > PHOTO_DATA_MAX) continue
      const thumb = await encode(draw(decoded, COVER_EDGE), 0.7)
      return { data, thumb, width: canvas.width, height: canvas.height }
    }
    throw new Error('This picture is too large')
  } finally {
    decoded.close()
  }
}
