import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/icons/Icon'
import { Button } from '@/components/ui/Button'
import { IMAGE_FORMATS, MEDIA_FORMATS, VIDEO_FORMATS, type MediaFormat, type MediaFormatId } from '@/domain/share/media'
import { download } from '@/lib/download'
import { canShareFile } from '@/lib/saveFile'
import { renderImage, renderVideo, type VideoKind } from './media/render'

export interface MediaKitProps {
  /** Start of every file name: "teleo-ojcze-nasz". */
  fileBase: string
  /** Sent with a shared file, where the receiving app takes text too. */
  caption: string
  title: string
  /** Prepares what the pictures and films need (fonts, the Guardian) once, before the first one is drawn. */
  prepare?: () => Promise<void>
  paintImage: (ctx: CanvasRenderingContext2D, format: MediaFormat) => void
  /** The film of a format: its length and how to paint any moment of it. */
  film: (format: MediaFormat) => {
    duration: number
    paint: (ctx: CanvasRenderingContext2D, time: number) => void
  }
}

type Status = { kind: 'info' | 'error'; text: string } | null

/** Shares a file through the system sheet where it takes files; elsewhere saves it. */
async function shareOrSave(file: File, caption: string, title: string): Promise<'shared' | 'saved' | 'cancelled'> {
  if (canShareFile(file)) {
    try {
      await navigator.share({ files: [file], text: caption, title })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      // NotAllowedError (the tap is too long ago) and others: fall back to saving.
    }
  }
  download(file, file.name)
  return 'saved'
}

function FormatLabel({ id }: { id: MediaFormatId }) {
  const { t } = useTranslation()
  const { width, height } = MEDIA_FORMATS[id]
  // A small frame in the format's proportions.
  const box = width > height ? { width: 22, height: Math.round((22 * height) / width) } : { width: Math.round((22 * width) / height), height: 22 }
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span className="grid size-7 shrink-0 place-items-center" aria-hidden>
        <span className="rounded-[3px] border-2 border-gold" style={box} />
      </span>
      <span className="min-w-0">
        <span className="block font-semibold text-ink">{t(`media.formats.${id}.name`)}</span>
        <span className="block text-xs text-ink-soft">{t(`media.formats.${id}.for`)}</span>
      </span>
    </span>
  )
}

/** A picture of a format, made once (a failed one is made again when asked for). */
type Pictures = (id: MediaFormatId) => Promise<File>

function ImageRow({ id, kit, picture, onStatus }: { id: MediaFormatId; kit: MediaKitProps; picture: Pictures; onStatus: (status: Status) => void }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const run = async (how: 'share' | 'download') => {
    setBusy(true)
    onStatus(null)
    try {
      // Drawn ahead (see MediaKit): the share sheet opens while the tap still counts, as iOS requires.
      const file = await picture(id)
      const fileName = file.name
      if (how === 'download') {
        download(file, fileName)
        onStatus({
          kind: 'info',
          text: t('media.downloaded', { name: fileName }),
        })
      } else if ((await shareOrSave(file, kit.caption, kit.title)) === 'saved') {
        onStatus({
          kind: 'info',
          text: t('media.downloaded', { name: fileName }),
        })
      }
    } catch {
      onStatus({ kind: 'error', text: t('media.failed') })
    } finally {
      setBusy(false)
    }
  }
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3" data-media={`image-${id}`}>
      <FormatLabel id={id} />
      <span className="flex gap-1">
        <Button size="sm" variant="secondary" icon="share-network" disabled={busy} onClick={() => void run('share')}>
          {t('media.share')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon="download-simple"
          disabled={busy}
          onClick={() => void run('download')}
          aria-label={`${t('media.download')}: ${t(`media.formats.${id}.name`)}`}
        >
          {t('media.download')}
        </Button>
      </span>
    </li>
  )
}

interface Film {
  file: File
  url: string
  kind: VideoKind
  seconds: number
}

function VideoRow({ id, kit, onStatus }: { id: MediaFormatId; kit: MediaKitProps; onStatus: (status: Status) => void }) {
  const { t } = useTranslation()
  const [progress, setProgress] = useState<number | null>(null)
  const [film, setFilm] = useState<Film | null>(null)
  const abort = useRef<AbortController | null>(null)

  useEffect(() => () => abort.current?.abort(), [])
  useEffect(() => (film ? () => URL.revokeObjectURL(film.url) : undefined), [film])

  const make = async () => {
    onStatus(null)
    setProgress(0)
    const controller = new AbortController()
    abort.current = controller
    try {
      await kit.prepare?.()
      const { duration, paint } = kit.film(MEDIA_FORMATS[id])
      const { blob, kind } = await renderVideo({
        format: MEDIA_FORMATS[id],
        duration,
        paint,
        onProgress: setProgress,
        signal: controller.signal,
      })
      const file = new File([blob], `${kit.fileBase}-${id}.${kind.extension}`, {
        type: kind.mime,
      })
      // Closed while finishing: no preview to show, and no object URL to leak.
      if (controller.signal.aborted) return
      setFilm({
        file,
        url: URL.createObjectURL(blob),
        kind,
        seconds: Math.round(duration),
      })
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        onStatus({
          kind: 'error',
          text: error instanceof Error && error.message === 'video-unsupported' ? t('media.unsupported') : t('media.failed'),
        })
      }
    } finally {
      setProgress(null)
      abort.current = null
    }
  }

  const share = async (how: 'share' | 'download') => {
    if (!film) return
    if (how === 'download' || (await shareOrSave(film.file, kit.caption, kit.title)) === 'saved') {
      if (how === 'download') download(film.file, film.file.name)
      onStatus({
        kind: 'info',
        text: t('media.downloaded', { name: film.file.name }),
      })
    }
  }

  return (
    <li className="py-3" data-media={`video-${id}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <FormatLabel id={id} />
        {progress !== null ? (
          <Button size="sm" variant="ghost" icon="x" onClick={() => abort.current?.abort()}>
            {t('media.cancel')}
          </Button>
        ) : film ? (
          <span className="flex gap-1">
            <Button size="sm" variant="secondary" icon="share-network" onClick={() => void share('share')}>
              {t('media.share')}
            </Button>
            <Button size="sm" variant="ghost" icon="download-simple" onClick={() => void share('download')}>
              {t('media.download')}
            </Button>
          </span>
        ) : (
          <Button size="sm" variant="secondary" icon="film-strip" onClick={() => void make()}>
            {t('media.make')}
          </Button>
        )}
      </div>
      {progress !== null && (
        <div className="mt-2" role="status">
          <div className="h-1.5 overflow-hidden rounded-full bg-sunk">
            <div className="h-full rounded-full bg-gold transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <p className="mt-1 text-xs text-ink-soft">{t('media.making', { percent: Math.round(progress * 100) })}</p>
        </div>
      )}
      {film && (
        <div className="mt-2 flex items-end gap-3">
          <video
            src={film.url}
            muted
            loop
            playsInline
            autoPlay
            controls
            aria-label={t('media.preview', {
              name: t(`media.formats.${id}.name`),
            })}
            className="max-h-56 w-auto max-w-[45%] rounded-xl border border-line bg-sunk"
          />
          <p className="text-xs text-ink-soft">
            {t('media.ready', { seconds: film.seconds })}
            {film.kind.extension === 'webm' && <span className="mt-1 block">{t('media.webm')}</span>}
          </p>
        </div>
      )}
    </li>
  )
}

/**
 * Pictures and films for the networks (DECISIONS #150): each format named with the networks it suits, made on the
 * device, shared as a file through the system sheet or saved. Mount it only while its sheet is open: the pictures are
 * drawn one after another as soon as it appears (a share sheet opens only close to the tap that asked for it, and
 * drawing plus fonts can take longer than that); a film is made when asked for.
 */
export function MediaKit(kit: MediaKitProps) {
  const { t } = useTranslation()
  const [status, setStatus] = useState<Status>(null)
  const films = typeof VideoEncoder !== 'undefined'
  const made = useRef(new Map<MediaFormatId, Promise<File>>())

  const picture: Pictures = (id) => {
    const ready = made.current.get(id)
    if (ready) return ready
    const making = (async () => {
      await kit.prepare?.()
      const blob = await renderImage(MEDIA_FORMATS[id], (ctx) => kit.paintImage(ctx, MEDIA_FORMATS[id]))
      return new File([blob], `${kit.fileBase}-${id}.png`, {
        type: 'image/png',
      })
    })()
    made.current.set(id, making)
    making.catch(() => made.current.delete(id))
    return making
  }

  useEffect(() => {
    let live = true
    void (async () => {
      for (const id of IMAGE_FORMATS) {
        if (!live) return
        await picture(id).catch(() => undefined)
      }
    })()
    return () => {
      live = false
    }
    // Once per opening of the sheet: the art does not change while it is open.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div>
      <h3 className="flex items-center gap-2 text-sm font-semibold tracking-wide text-ink-soft uppercase">
        <Icon name="image" size={18} />
        {t('media.images')}
      </h3>
      <ul className="divide-y divide-line">
        {IMAGE_FORMATS.map((id) => (
          <ImageRow key={id} id={id} kit={kit} picture={picture} onStatus={setStatus} />
        ))}
      </ul>
      <h3 className="mt-4 flex items-center gap-2 text-sm font-semibold tracking-wide text-ink-soft uppercase">
        <Icon name="film-strip" size={18} />
        {t('media.videos')}
      </h3>
      {films ? (
        <ul className="divide-y divide-line">
          {VIDEO_FORMATS.map((id) => (
            <VideoRow key={id} id={id} kit={kit} onStatus={setStatus} />
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-ink-soft">{t('media.unsupported')}</p>
      )}
      {status && (
        <p role="status" className={status.kind === 'error' ? 'mt-3 text-sm font-medium text-bad' : 'mt-3 text-sm font-medium text-ink'}>
          {status.text}
        </p>
      )}
    </div>
  )
}
