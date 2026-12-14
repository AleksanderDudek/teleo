import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Guardian } from '@/components/brand/Guardian'
import { APP_URL } from '@/components/support/links'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { IconHalo } from '@/components/ui/IconHalo'
import { promoTimeline } from '@/domain/share/media'
import { cn } from '@/lib/cn'
import { MediaKit } from './MediaKit'
import { paintPromoFrame, paintPromoImage, promoFrameKey, type PromoArt } from './media/drawPromo'
import { fontsReady, loadSvg, standaloneSvg } from './media/paint'
import { systemShare } from './shareSheet'

/** The ready materials (DECISIONS #151): the description to paste, the app's film and pictures for every network. */
export function ShareKitDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const [note, setNote] = useState<string | null>(null)
  const figureBox = useRef<HTMLDivElement>(null)
  const guardian = useRef<HTMLImageElement | null>(null)
  const post = t('shareApp.post', { url: APP_URL })

  const art = (): PromoArt => ({
    headline: t('shareApp.art.headline'),
    lead: t('shareApp.art.lead'),
    demo: t('shareApp.art.demo'),
    demoCaption: t('shareApp.art.demoCaption'),
    points: [t('shareApp.art.point1'), t('shareApp.art.point2'), t('shareApp.art.point3')],
    invite: t('shareApp.art.invite'),
    url: APP_URL,
    guardian: guardian.current,
  })

  const prepare = async () => {
    await fontsReady()
    if (guardian.current) return
    const svg = figureBox.current?.querySelector('svg')
    guardian.current = svg ? await loadSvg(standaloneSvg(svg, 640)).catch(() => null) : null
  }

  const copyPost = async () => {
    try {
      await navigator.clipboard.writeText(post)
      setNote(t('shareApp.descriptionCopied'))
    } catch {
      setNote(t('share.unsupported'))
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={t('shareApp.kitTitle')} description={t('shareApp.kitHint')}>
      <section aria-labelledby="kit-description">
        <h3 id="kit-description" className="text-sm font-semibold tracking-wide text-ink-soft uppercase">
          {t('shareApp.descriptionHeading')}
        </h3>
        <p className="mt-2 rounded-2xl bg-sunk px-4 py-3 text-sm whitespace-pre-line text-ink" data-testid="kit-post">
          {post}
        </p>
        <Button className="mt-2" size="sm" variant="secondary" icon="copy" onClick={() => void copyPost()}>
          {t('shareApp.copyDescription')}
        </Button>
        {note && (
          <p role="status" className="mt-2 text-sm font-medium text-ink">
            {note}
          </p>
        )}
      </section>
      {/* Mounted only while open: its pictures are drawn as it appears, a film in the making stops when it closes. */}
      {open && (
        <div className="mt-6 border-t border-line pt-4">
          <MediaKit
            key={post}
            cacheKey={`app:${post}`}
            fileBase="teleo"
            caption={post}
            title="Teleo"
            prepare={prepare}
            paintImage={(ctx, format) => paintPromoImage(ctx, format, art())}
            film={(format) => {
              const content = art()
              const timeline = promoTimeline(content.demo.split(/\s+/u).length)
              return {
                duration: timeline.duration,
                paint: (ctx, time) => paintPromoFrame(ctx, format, content, timeline, time),
                frameKey: (time) => promoFrameKey(timeline, content.points.length, time),
              }
            }}
          />
        </div>
      )}
      {/* The Guardian drawn into the pictures; his SVG uses fixed pigments, so it renders on its own. */}
      <div ref={figureBox} hidden aria-hidden>
        {open && <Guardian mood="welcome" size={320} decorative />}
      </div>
    </Dialog>
  )
}

/**
 * Under the support window (DECISIONS #151): the simplest help is sending Teleo to friends. One button opens the
 * system share sheet with an invitation and the address; the ready film, pictures and description are a tap away.
 */
export function ShareAppBanner({ className }: { className?: string }) {
  const { t } = useTranslation()
  const titleId = useId()
  const [kitOpen, setKitOpen] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  const recommend = async () => {
    setNote(null)
    const result = await systemShare({
      title: 'Teleo',
      text: t('shareApp.text'),
      url: APP_URL,
    })
    if (result === 'copied') setNote(t('share.copied'))
    else if (result === 'unsupported') setNote(t('share.unsupported'))
  }

  return (
    <aside aria-labelledby={titleId} className={cn('card relative overflow-hidden px-6 pt-6 pb-5', className)}>
      <div className="flex items-start gap-4">
        <IconHalo icon="megaphone-simple" tone="gold" size={52} iconSize={26} />
        <div className="min-w-0 flex-1">
          <p className="rubric">{t('shareApp.rubric')}</p>
          <h2 id={titleId} className="mt-0.5 text-2xl font-semibold">
            {t('shareApp.title')}
          </h2>
        </div>
      </div>
      <p className="mt-3 text-ink-soft">{t('shareApp.line')}</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Button size="lg" variant="gold" icon="share-network" block onClick={() => void recommend()}>
          {t('shareApp.button')}
        </Button>
        <Button size="lg" variant="secondary" icon="film-strip" block onClick={() => setKitOpen(true)} aria-haspopup="dialog">
          {t('shareApp.kit')}
        </Button>
      </div>
      {note && (
        <p role="status" className="mt-3 text-sm font-medium text-ink">
          {note}
        </p>
      )}
      <ShareKitDialog open={kitOpen} onClose={() => setKitOpen(false)} />
    </aside>
  )
}
