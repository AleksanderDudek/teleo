import { filmFrames, type MediaFormat } from '@/domain/share/media'
import { canvasOf, fontsReady, toPng } from './paint'

/*
 * Pictures and films are made on the device (DECISIONS #150): a canvas, then PNG — or WebCodecs through Mediabunny
 * (a lazy chunk, loaded only when a film is made): MP4/H.264, which every network takes; WebM/VP9 where the browser
 * cannot encode H.264; no film where it can encode neither.
 */

type Painter = (ctx: CanvasRenderingContext2D, time: number) => void

export async function renderImage(format: MediaFormat, paint: (ctx: CanvasRenderingContext2D) => void): Promise<Blob> {
  await fontsReady()
  const { canvas, ctx } = canvasOf(format)
  paint(ctx)
  return toPng(canvas)
}

export interface VideoKind {
  container: 'mp4' | 'webm'
  codec: 'avc' | 'vp9' | 'vp8'
  mime: string
  extension: 'mp4' | 'webm'
}

const KINDS: readonly VideoKind[] = [
  { container: 'mp4', codec: 'avc', mime: 'video/mp4', extension: 'mp4' },
  { container: 'webm', codec: 'vp9', mime: 'video/webm', extension: 'webm' },
  { container: 'webm', codec: 'vp8', mime: 'video/webm', extension: 'webm' },
]

/** Text on a still ground: a modest bitrate is sharp, and keeps a minute's film small enough to send. */
const BITRATE = 3_000_000
const FPS = 30

const kinds = new Map<string, Promise<VideoKind | null>>()

/** The film this browser can make at this size, or `null` (no WebCodecs, or no encoder); asked once per size. */
export function videoKind(format: MediaFormat): Promise<VideoKind | null> {
  const size = `${format.width}x${format.height}`
  let kind = kinds.get(size)
  if (!kind) {
    kind = findKind(format)
    kinds.set(size, kind)
  }
  return kind
}

async function findKind(format: MediaFormat): Promise<VideoKind | null> {
  if (typeof VideoEncoder === 'undefined') return null
  try {
    const { canEncodeVideo } = await import('mediabunny')
    for (const kind of KINDS) {
      if (await canEncodeVideo(kind.codec, { width: format.width, height: format.height, frameRate: FPS, bitrate: BITRATE })) return kind
    }
  } catch {
    // The chunk did not load (offline before it was cached) or the check failed: no film.
    kinds.delete(`${format.width}x${format.height}`)
  }
  return null
}

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

/**
 * Paints `duration` seconds and encodes them; `onProgress` gets 0…1. With `frameKey` (what the picture shows at a
 * moment) a still picture becomes one long frame and is painted once (DECISIONS #166): a prayer's film is made several
 * times faster. Without it, every frame at 30 fps.
 */
export async function renderVideo({
  format,
  duration,
  paint,
  frameKey,
  onProgress,
  signal,
}: {
  format: MediaFormat
  duration: number
  paint: Painter
  frameKey?: (time: number) => string
  onProgress?: (share: number) => void
  signal?: AbortSignal
}): Promise<{ blob: Blob; kind: VideoKind }> {
  const kind = await videoKind(format)
  if (!kind) throw new Error('video-unsupported')
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality, WebMOutputFormat } = await import('mediabunny')
  await fontsReady()
  const { canvas, ctx } = canvasOf(format)
  const output = new Output({
    format: kind.container === 'mp4' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
    target: new BufferTarget(),
  })
  const source = new CanvasSource(canvas, { codec: kind.codec, quality: new Quality({ bitrate: BITRATE, bitrateMode: 'variable' }), keyFrameInterval: 2 })
  output.addVideoTrack(source, { frameRate: FPS })
  await output.start()
  const frames = filmFrames(duration, FPS, frameKey ?? ((time) => String(Math.round(time * FPS))))
  let painted: string | undefined
  try {
    for (const [index, frame] of frames.entries()) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      if (frame.key !== painted) {
        paint(ctx, frame.time)
        painted = frame.key
      }
      await source.add(frame.time, frame.duration)
      if (index % 10 === 0) {
        onProgress?.(frame.time / duration)
        await nextTask() // let the progress bar and taps through
      }
    }
    await output.finalize()
  } catch (error) {
    await output.cancel().catch(() => undefined)
    throw error
  }
  onProgress?.(1)
  const buffer = output.target.buffer
  if (!buffer) throw new Error('video-empty')
  return { blob: new Blob([buffer], { type: kind.mime }), kind }
}
