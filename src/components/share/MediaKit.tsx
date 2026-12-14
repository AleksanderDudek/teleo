import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/icons/Icon'
import { Button } from '@/components/ui/Button'
import { IMAGE_FORMATS, MEDIA_FORMATS, VIDEO_FORMATS, type MediaFormat, type MediaFormatId } from '@/domain/share/media'
import { download } from '@/lib/download'
import { canShareFile } from '@/lib/saveFile'
import { kitStore, urlFor, type KitStore, type MadeFilm } from './media/cache'
import { renderImage, renderVideo } from './media/render'

export interface MediaKitProps {
  /**
   * What the pictures show (the prayer's words in its language, the app's texts): pictures and films made under one key
   * are kept and shown again at once the next time the sheet opens (DECISIONS #166).
   */
  cacheKey: string
  /** Start of every file name: "teleo-ojcze-nasz". */
  fileBase: string
  /** Sent with a shared file, where the receiving app takes text too. */
  caption: string
  title: string
  /** Prepares what the pictures and films need (fonts, the Guardian) once, before the first one is drawn. */
  prepare?: () => Promise<void>
  paintImage: (ctx: CanvasRenderingContext2D, format: MediaFormat) => void
  /** The film of a format: its length, how to paint any moment of it and what that moment shows (equal = still). */
  film: (format: MediaFormat) => {
    duration: number
    paint: (ctx: CanvasRenderingContext2D, time: number) => void
    frameKey?: (time: number) => string
  }
}

type Status = { kind: 'info' | 'error'; text: string } | null

type FilmState = { step: 'waiting' } | { step: 'making'; progress: number } | { step: 'ready'; film: MadeFilm } | { step: 'failed' }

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

const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError'

/** The frame a tile shows its picture in: the format's own proportions, at the tile's height. */
function frameStyle(id: MediaFormatId) {
  const { width, height } = MEDIA_FORMATS[id]
  return { aspectRatio: `${width} / ${height}` }
}

function Caption({ id }: { id: MediaFormatId }) {
  const { t } = useTranslation()
  return (
    <>
      <p className="mt-1.5 text-sm leading-tight font-semibold text-ink">{t(`media.formats.${id}.name`)}</p>
      <p className="line-clamp-2 text-xs text-ink-soft">{t(`media.formats.${id}.for`)}</p>
    </>
  )
}

function Actions({ id, ready, onShare, onDownload }: { id: MediaFormatId; ready: boolean; onShare: () => void; onDownload: () => void }) {
  const { t } = useTranslation()
  return (
    <span className="mt-auto flex items-center gap-1 pt-2">
      <Button size="sm" variant="secondary" icon="share-network" disabled={!ready} onClick={onShare}>
        {t('media.share')}
      </Button>
      <Button size="sm" variant="ghost" icon="download-simple" className="px-3" disabled={!ready} onClick={onDownload} aria-label={`${t('media.download')}: ${t(`media.formats.${id}.name`)}`} />
    </span>
  )
}

/** A picture as it will be sent, with Share and Download under it. */
function PictureTile({ id, file, failed, kit, store, onStatus }: { id: MediaFormatId; file?: File; failed: boolean; kit: MediaKitProps; store: KitStore; onStatus: (status: Status) => void }) {
  const { t } = useTranslation()
  const url = file && urlFor(store, file)
  const send = async (how: 'share' | 'download') => {
    if (!file) return
    onStatus(null)
    // Drawn ahead: the share sheet opens while the tap still counts, as iOS requires.
    if (how === 'download' || (await shareOrSave(file, kit.caption, kit.title)) === 'saved') {
      if (how === 'download') download(file, file.name)
      onStatus({ kind: 'info', text: t('media.downloaded', { name: file.name }) })
    }
  }
  return (
    <li className="flex w-40 shrink-0 snap-start flex-col" data-media={`image-${id}`}>
      <div className="flex h-44 items-center justify-center overflow-hidden rounded-xl border border-line bg-sunk p-1.5">
        {url ? (
          <img src={url} alt={t('media.preview', { name: t(`media.formats.${id}.name`) })} className="max-h-full max-w-full rounded-md object-contain shadow-sm" />
        ) : (
          <span aria-hidden className={failed ? 'grid h-full place-items-center text-ink-faint' : 'h-full max-w-full animate-pulse rounded-md bg-line/50'} style={frameStyle(id)}>
            {failed && <Icon name="warning" size={22} />}
          </span>
        )}
      </div>
      <Caption id={id} />
      <Actions id={id} ready={Boolean(file)} onShare={() => void send('share')} onDownload={() => void send('download')} />
    </li>
  )
}

/** A film: its picture while it is made, then the film itself, playing silently. */
function FilmTile({
  id,
  state,
  poster,
  kit,
  store,
  onRetry,
  onStatus,
}: {
  id: MediaFormatId
  state: FilmState
  poster?: File
  kit: MediaKitProps
  store: KitStore
  onRetry: () => void
  onStatus: (status: Status) => void
}) {
  const { t } = useTranslation()
  const film = state.step === 'ready' ? state.film : undefined
  const filmUrl = film && urlFor(store, film.file)
  const posterUrl = poster && urlFor(store, poster)
  const send = async (how: 'share' | 'download') => {
    if (!film) return
    onStatus(null)
    if (how === 'download' || (await shareOrSave(film.file, kit.caption, kit.title)) === 'saved') {
      if (how === 'download') download(film.file, film.file.name)
      onStatus({ kind: 'info', text: t('media.downloaded', { name: film.file.name }) })
    }
  }
  const percent = state.step === 'making' ? Math.round(state.progress * 100) : 0
  return (
    <li className="flex w-40 shrink-0 snap-start flex-col" data-media={`video-${id}`}>
      <div className="relative flex h-44 items-center justify-center overflow-hidden rounded-xl border border-line bg-sunk p-1.5">
        {filmUrl ? (
          <video
            src={filmUrl}
            muted
            loop
            playsInline
            autoPlay
            aria-label={t('media.preview', { name: t(`media.formats.${id}.name`) })}
            className="max-h-full max-w-full rounded-md object-contain shadow-sm"
          />
        ) : (
          <>
            {posterUrl ? (
              <img src={posterUrl} alt="" className="max-h-full max-w-full rounded-md object-contain opacity-40" />
            ) : (
              <span aria-hidden className="h-full max-w-full rounded-md bg-line/50" style={frameStyle(id)} />
            )}
            <span className="absolute inset-0 grid place-items-center p-3 text-center">
              {state.step === 'failed' ? (
                <Button size="xs" variant="secondary" icon="arrow-counter-clockwise" onClick={onRetry}>
                  {t('media.retry')}
                </Button>
              ) : (
                <span role="status" className="w-full">
                  <Icon name="film-strip" size={26} className="mx-auto" />
                  <span className="mt-1 block text-xs font-semibold text-ink">
                    {state.step === 'making' ? t('media.making', { percent }) : t('media.queued')}
                  </span>
                  <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-surface">
                    <span className="block h-full rounded-full bg-gold transition-[width]" style={{ width: `${percent}%` }} />
                  </span>
                </span>
              )}
            </span>
          </>
        )}
      </div>
      <Caption id={id} />
      {film && (
        <p className="text-xs text-ink-soft">
          {t('media.ready', { seconds: film.seconds })}
          {film.kind.extension === 'webm' && <span className="mt-0.5 block">{t('media.webm')}</span>}
        </p>
      )}
      <Actions id={id} ready={Boolean(film)} onShare={() => void send('share')} onDownload={() => void send('download')} />
    </li>
  )
}

/**
 * Pictures and films for the networks (DECISIONS #150, #166): ready by themselves. Mount it only while its sheet is
 * open: the pictures are drawn as soon as it appears, one after another (a share sheet opens only close to the tap
 * that asked for it, so they must be ready before the tap), then the films are made, upright first. Each shows as it
 * will be sent, with Share and Download under it. What was made stays for the next opening (`cacheKey`); a film in
 * the making stops when the sheet closes.
 */
export function MediaKit(kit: MediaKitProps) {
  const { t } = useTranslation()
  const [status, setStatus] = useState<Status>(null)
  const canFilm = typeof VideoEncoder !== 'undefined'
  const store = useMemo(() => kitStore(kit.cacheKey), [kit.cacheKey])
  const [pictures, setPictures] = useState<Partial<Record<MediaFormatId, File | 'failed'>>>({})
  // Films made at an earlier opening show at once.
  const [films, setFilms] = useState<Partial<Record<MediaFormatId, FilmState>>>(() =>
    Object.fromEntries(VIDEO_FORMATS.map((id) => [id, store.films.has(id) ? { step: 'ready', film: store.films.get(id)! } : { step: 'waiting' }])),
  )
  const [unsupported, setUnsupported] = useState(!canFilm)
  const kitRef = useRef(kit)
  useEffect(() => {
    kitRef.current = kit
  })
  const running = useRef(new Set<AbortController>())

  const picture = (id: MediaFormatId): Promise<File> => {
    const ready = store.pictures.get(id)
    if (ready) return ready
    const making = (async () => {
      const current = kitRef.current
      await current.prepare?.()
      const blob = await renderImage(MEDIA_FORMATS[id], (ctx) => current.paintImage(ctx, MEDIA_FORMATS[id]))
      return new File([blob], `${current.fileBase}-${id}.png`, { type: 'image/png' })
    })()
    store.pictures.set(id, making)
    making.catch(() => store.pictures.delete(id))
    return making
  }

  /** Makes one film; `false` when this browser can make none. */
  const makeFilm = async (id: MediaFormatId, signal: AbortSignal): Promise<boolean> => {
    const made = store.films.get(id)
    if (made) {
      setFilms((now) => ({ ...now, [id]: { step: 'ready', film: made } }))
      return true
    }
    setFilms((now) => ({ ...now, [id]: { step: 'making', progress: 0 } }))
    try {
      const current = kitRef.current
      await current.prepare?.()
      const { duration, paint, frameKey } = current.film(MEDIA_FORMATS[id])
      const { blob, kind } = await renderVideo({
        format: MEDIA_FORMATS[id],
        duration,
        paint,
        frameKey,
        signal,
        onProgress: (progress) => {
          if (!signal.aborted) setFilms((now) => ({ ...now, [id]: { step: 'making', progress } }))
        },
      })
      const film: MadeFilm = { file: new File([blob], `${current.fileBase}-${id}.${kind.extension}`, { type: kind.mime }), kind, seconds: Math.round(duration) }
      store.films.set(id, film)
      if (!signal.aborted) setFilms((now) => ({ ...now, [id]: { step: 'ready', film } }))
      return true
    } catch (error) {
      if (isAbort(error) || signal.aborted) return true
      if (error instanceof Error && error.message === 'video-unsupported') {
        setUnsupported(true)
        return false
      }
      setFilms((now) => ({ ...now, [id]: { step: 'failed' } }))
      return true
    }
  }

  const retry = (id: MediaFormatId) => {
    const controller = new AbortController()
    running.current.add(controller)
    setStatus(null)
    void makeFilm(id, controller.signal).finally(() => running.current.delete(controller))
  }

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const all = running.current
    all.add(controller)
    void (async () => {
      for (const id of IMAGE_FORMATS) {
        if (signal.aborted) return
        const file = await picture(id).catch(() => 'failed' as const)
        if (!signal.aborted) setPictures((now) => ({ ...now, [id]: file }))
      }
      if (!canFilm) return
      for (const id of VIDEO_FORMATS) {
        if (signal.aborted || !(await makeFilm(id, signal))) return
      }
    })().finally(() => all.delete(controller))
    return () => {
      for (const running of all) running.abort()
      all.clear()
    }
    // Once per opening: the art does not change while the sheet is open (callers key the kit by `cacheKey`).
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const fileOf = (id: MediaFormatId) => {
    const made = pictures[id]
    return made instanceof File ? made : undefined
  }

  return (
    <div>
      <h3 className="flex items-center gap-2 text-sm font-semibold tracking-wide text-ink-soft uppercase">
        <Icon name="image" size={18} />
        {t('media.images')}
      </h3>
      <ul className="-mx-1 mt-2 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
        {IMAGE_FORMATS.map((id) => (
          <PictureTile key={id} id={id} file={fileOf(id)} failed={pictures[id] === 'failed'} kit={kit} store={store} onStatus={setStatus} />
        ))}
      </ul>
      <h3 className="mt-4 flex items-center gap-2 text-sm font-semibold tracking-wide text-ink-soft uppercase">
        <Icon name="film-strip" size={18} />
        {t('media.videos')}
      </h3>
      {unsupported ? (
        <p className="mt-2 text-sm text-ink-soft">{t('media.unsupported')}</p>
      ) : (
        <ul className="-mx-1 mt-2 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
          {VIDEO_FORMATS.map((id) => (
            <FilmTile key={id} id={id} state={films[id] ?? { step: 'waiting' }} poster={fileOf(id)} kit={kit} store={store} onRetry={() => retry(id)} onStatus={setStatus} />
          ))}
        </ul>
      )}
      {status && (
        <p role="status" className={status.kind === 'error' ? 'mt-3 text-sm font-medium text-bad' : 'mt-3 text-sm font-medium text-ink'}>
          {status.text}
        </p>
      )}
    </div>
  )
}
