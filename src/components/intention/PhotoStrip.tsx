import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/icons/Icon'
import { cn } from '@/lib/cn'

export interface StripPhoto {
  id: string
  data: string
  thumb: string
}

/**
 * The photographs of an intention (DECISIONS #189): a row one swipes through; a tap opens the picture whole.
 * `large` is the gallery of an intention's own page, else the quiet strip under its words.
 */
export function PhotoStrip({ photos, large, className }: { photos: readonly StripPhoto[]; large?: boolean; className?: string }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<number | null>(null)
  if (photos.length === 0) return null
  return (
    <>
      <ul data-testid="photo-strip" className={cn('flex snap-x gap-3 overflow-x-auto overscroll-x-contain pb-1', className)}>
        {photos.map((photo, index) => (
          <li key={photo.id} className="shrink-0 snap-start">
            <button
              type="button"
              onClick={() => setOpen(index)}
              aria-label={t('dreams.openPhoto', { n: index + 1, total: photos.length })}
              className={cn('block overflow-hidden rounded-2xl border border-line bg-sunk', large ? 'h-56 sm:h-72' : 'h-28')}
            >
              <img src={large ? photo.data : photo.thumb} alt="" loading="lazy" decoding="async" className="h-full w-auto max-w-[80vw] object-cover" />
            </button>
          </li>
        ))}
      </ul>
      {open !== null && <Lightbox photos={photos} start={open} onClose={() => setOpen(null)} />}
    </>
  )
}

/** One photograph whole, over everything; arrows and swipes of the keyboard move between them. */
function Lightbox({ photos, start, onClose }: { photos: readonly StripPhoto[]; start: number; onClose: () => void }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDialogElement>(null)
  const [index, setIndex] = useState(start)
  const photo = photos[Math.min(index, photos.length - 1)]
  const many = photos.length > 1
  const step = (by: number) => setIndex((current) => (current + by + photos.length) % photos.length)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  if (!photo) return null
  const round = 'inline-flex size-11 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/75'
  return (
    // Backdrop click is a mouse convenience; keyboard users close with Escape (onCancel).
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={ref}
      data-testid="photo-lightbox"
      aria-label={t('dreams.photoOf', { n: index + 1, total: photos.length })}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      onKeyDown={(event) => {
        if (!many) return
        if (event.key === 'ArrowLeft') step(-1)
        if (event.key === 'ArrowRight') step(1)
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-black/90 p-0 backdrop:bg-black"
    >
      <div className="pointer-events-none flex h-full w-full items-center justify-center p-2">
        <img src={photo.data} alt={t('dreams.photoOf', { n: index + 1, total: photos.length })} className="pointer-events-auto max-h-full max-w-full rounded-lg object-contain" />
      </div>
      <button type="button" onClick={onClose} aria-label={t('common.close')} className={cn(round, 'absolute top-[max(env(safe-area-inset-top),0.75rem)] right-3')}>
        <Icon name="x" size={22} tone="plain" />
      </button>
      {many && (
        <>
          <button type="button" onClick={() => step(-1)} aria-label={t('dreams.previousPhoto')} className={cn(round, 'absolute top-1/2 left-3 -translate-y-1/2')}>
            <Icon name="caret-left" size={22} tone="plain" />
          </button>
          <button type="button" onClick={() => step(1)} aria-label={t('dreams.nextPhoto')} className={cn(round, 'absolute top-1/2 right-3 -translate-y-1/2')}>
            <Icon name="caret-right" size={22} tone="plain" />
          </button>
          <p aria-hidden className="tabular absolute bottom-[max(env(safe-area-inset-bottom),0.75rem)] left-1/2 -translate-x-1/2 rounded-full bg-black/55 px-3 py-1 text-sm font-semibold text-white">
            {index + 1} / {photos.length}
          </p>
        </>
      )}
    </dialog>
  )
}
