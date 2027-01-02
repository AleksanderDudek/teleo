import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon, type IconName } from '@/components/icons/Icon'
import { APP_URL } from '@/components/support/links'
import { Button } from '@/components/ui/Button'
import type { ButtonSize, ButtonVariant } from '@/components/ui/buttonClasses'
import { buttonClasses } from '@/components/ui/buttonClasses'
import { Dialog } from '@/components/ui/Dialog'
import type { Segment, TextItem } from '@/db/types'
import { prayerFrameKey, prayerTimeline } from '@/domain/share/media'
import { isOwnWords } from '@/domain/text/ownWords'
import { useText } from '@/hooks/useText'
import { cn } from '@/lib/cn'
import { MediaKit } from './MediaKit'
import { paintPrayerFrame, paintPrayerImage, type PrayerArt } from './media/drawPrayer'
import { fontsReady } from './media/paint'
import { directLinks, fileSlug, prayerLink, prayerWords, type DirectLink } from './shareHelpers'
import { systemShare } from './shareSheet'

const LINK_ICONS: Record<DirectLink['id'], IconName> = {
  whatsapp: 'whatsapp-logo',
  telegram: 'telegram-logo',
  facebook: 'facebook-logo',
  x: 'x-logo',
  email: 'envelope-simple',
}

function SharePanel({ text, segments }: { text: TextItem; segments: Segment[] }) {
  const { t } = useTranslation()
  const [link, setLink] = useState<string | null | undefined>(undefined)
  const [note, setNote] = useState<string | null>(null)
  const sentences = useMemo(() => segments.map((segment) => segment.content), [segments])
  // A moment for own words is nothing to read on a picture or in a film; the words sent as text keep it.
  const shown = useMemo(() => sentences.filter((sentence) => !isOwnWords(sentence)), [sentences])

  useEffect(() => {
    let live = true
    void prayerLink(text).then(
      (url) => live && setLink(url),
      () => live && setLink(null),
    )
    return () => {
      live = false
    }
  }, [text])

  const invite = t('sharePrayer.invite', { title: text.title })
  const address = link ?? APP_URL
  const words = prayerWords({ title: text.title, sentences, splitMode: text.splitMode, footer: t('sharePrayer.wordsFooter'), url: address })

  const send = async (what: 'link' | 'words') => {
    setNote(null)
    const result =
      what === 'link'
        ? await systemShare({ title: text.title, text: invite, url: address })
        : await systemShare({ title: text.title, text: words })
    if (result === 'copied') setNote(what === 'link' ? t('sharePrayer.linkCopied') : t('sharePrayer.wordsCopied'))
    else if (result === 'unsupported') setNote(t('share.unsupported'))
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(address)
      setNote(t('sharePrayer.linkCopied'))
    } catch {
      setNote(t('share.unsupported'))
    }
  }

  const art: PrayerArt = {
    rubric: t(`textTypes.${text.type}`),
    title: text.title,
    sentences: shown,
    more: t('media.art.more'),
    invite: t('media.art.invite'),
    closing: t('media.art.closing'),
    url: APP_URL,
  }
  // The pictures show the art: the same art finds them made already (DECISIONS #166).
  const mediaKey = `prayer:${JSON.stringify(art)}`

  return (
    <div>
      <figure className="rounded-2xl bg-sunk px-4 py-3">
        <p className="rubric text-[0.75rem]">{t(`textTypes.${text.type}`)}</p>
        <p className="font-serif text-lg font-semibold">{text.title}</p>
        {shown[0] && <p className="mt-1 line-clamp-2 font-serif text-ink-soft italic">{shown[0]}</p>}
      </figure>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Button icon="paper-plane-tilt" block disabled={link === undefined} onClick={() => void send('link')}>
          {link === undefined ? t('sharePrayer.preparingLink') : t('sharePrayer.link')}
        </Button>
        <Button icon="quotes" variant="secondary" block onClick={() => void send('words')}>
          {t('sharePrayer.words')}
        </Button>
      </div>
      <p className="mt-2 text-sm text-ink-soft">{link === null ? t('sharePrayer.noLink') : t('sharePrayer.linkHint')}</p>

      {link && (
        <div className="mt-3">
          <p className="text-xs font-semibold tracking-wide text-ink-soft uppercase">{t('sharePrayer.other')}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <Button size="sm" variant="ghost" icon="link" onClick={() => void copyLink()}>
              {t('sharePrayer.copyLink')}
            </Button>
            {directLinks({ text: invite, url: link, subject: text.title }).map((direct) => (
              <a
                key={direct.id}
                href={direct.url}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(buttonClasses({ variant: 'ghost', size: 'sm' }), 'gap-1.5')}
              >
                <Icon name={LINK_ICONS[direct.id]} size={16} />
                {direct.id === 'x' ? 'X' : direct.id === 'facebook' ? 'Facebook' : direct.id === 'whatsapp' ? 'WhatsApp' : t(`sharePrayer.${direct.id}`)}
              </a>
            ))}
          </div>
        </div>
      )}

      {note && (
        <p role="status" className="mt-3 text-sm font-medium text-ink">
          {note}
        </p>
      )}

      <section aria-labelledby="share-media-heading" className="mt-6 border-t border-line pt-4">
        <h3 id="share-media-heading" className="font-serif text-xl font-semibold">
          {t('media.heading')}
        </h3>
        <p className="mt-1 mb-3 text-sm text-ink-soft">{t('media.hint')}</p>
        <MediaKit
          key={mediaKey}
          cacheKey={mediaKey}
          fileBase={`teleo-${fileSlug(text.title)}`}
          caption={`${invite}\n${address}`}
          title={text.title}
          prepare={fontsReady}
          paintImage={(ctx, format) => paintPrayerImage(ctx, format, art)}
          film={(format) => {
            const timeline = prayerTimeline(shown)
            const cache = new Map()
            return {
              duration: timeline.duration,
              paint: (ctx, time) => paintPrayerFrame(ctx, format, art, timeline, time, cache),
              frameKey: (time) => prayerFrameKey(timeline, time),
            }
          }}
        />
      </section>
    </div>
  )
}

/** The share sheet of one prayer (DECISIONS #149): a link, the words, pictures and films. Reads the text when open. */
export function PrayerShareDialog({ textId, open, onClose }: { textId: string; open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const view = useText(open ? textId : undefined)
  return (
    <Dialog open={open} onClose={onClose} title={t('sharePrayer.barLabel')} description={t('sharePrayer.intro')}>
      {view && <SharePanel text={view.text} segments={view.segments} />}
    </Dialog>
  )
}

/** "Share" for one prayer: the button and its sheet. */
export function PrayerShareButton({
  textId,
  label,
  variant = 'secondary',
  size,
  block,
  className,
}: {
  textId: string
  label?: string
  variant?: ButtonVariant
  size?: ButtonSize
  block?: boolean
  className?: string
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant={variant} size={size} block={block} className={className} icon="share-network" onClick={() => setOpen(true)} aria-haspopup="dialog">
        {label ?? t('sharePrayer.button')}
      </Button>
      <PrayerShareDialog textId={textId} open={open} onClose={() => setOpen(false)} />
    </>
  )
}
