import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { Guardian } from '@/components/brand/Guardian'
import { paintPrayerFrame, paintPrayerImage, type PrayerArt } from '@/components/share/media/drawPrayer'
import { paintPromoFrame, paintPromoImage, type PromoArt } from '@/components/share/media/drawPromo'
import { canvasOf, fontsReady, loadSvg, standaloneSvg } from '@/components/share/media/paint'
import { APP_URL } from '@/components/support/links'
import { MEDIA_FORMATS, prayerTimeline, promoTimeline, type MediaFormat, type MediaFormatId } from '@/domain/share/media'
import type { Lang } from '@/domain/types'
import { initI18n } from '@/i18n'
import '@/index.css'

/*
 * Development only (`npm run og`, scripts/social/render.html): draws the same pictures and film frames as the app's
 * share sheets, for the link previews `public/og-en.jpg` and `public/og.jpg`, and for looking at every format at once.
 */

let figure: Promise<HTMLImageElement | null> | undefined

/** The Guardian as a picture, drawn once from his component. */
function guardian(): Promise<HTMLImageElement | null> {
  figure ??= (async () => {
    const box = document.getElementById('figure')
    if (!box) return null
    flushSync(() => createRoot(box).render(<Guardian mood="welcome" size={320} decorative />))
    const svg = box.querySelector('svg')
    return svg ? loadSvg(standaloneSvg(svg, 640)) : null
  })()
  return figure
}

async function promoArt(lang: Lang): Promise<PromoArt> {
  const i18n = await initI18n(lang)
  const t = i18n.getFixedT(lang)
  return {
    headline: t('shareApp.art.headline'),
    lead: t('shareApp.art.lead'),
    demo: t('shareApp.art.demo'),
    demoCaption: t('shareApp.art.demoCaption'),
    points: [t('shareApp.art.point1'), t('shareApp.art.point2'), t('shareApp.art.point3')],
    invite: t('shareApp.art.invite'),
    url: APP_URL,
    guardian: await guardian(),
  }
}

async function prayerArt(lang: Lang, title: string, sentences: string[]): Promise<PrayerArt> {
  const i18n = await initI18n(lang)
  const t = i18n.getFixedT(lang)
  return { rubric: t('textTypes.prayer'), title, sentences, more: t('media.art.more'), invite: t('media.art.invite'), closing: t('media.art.closing'), url: APP_URL }
}

function draw(format: MediaFormat, paint: (ctx: CanvasRenderingContext2D) => void, type = 'image/png'): string {
  const { canvas, ctx } = canvasOf(format)
  paint(ctx)
  return canvas.toDataURL(type, 0.9)
}

const formatOf = (id: MediaFormatId | MediaFormat): MediaFormat => (typeof id === 'string' ? MEDIA_FORMATS[id] : id)

const api = {
  /** `type` 'image/jpeg' for the link preview: messengers drop previews of more than about 600 KB. */
  async promoImage(lang: Lang, format: MediaFormatId | MediaFormat, type?: string, points?: PromoArt['points']) {
    await fontsReady()
    const own = await promoArt(lang)
    const art = points ? { ...own, points } : own
    return draw(formatOf(format), (ctx) => paintPromoImage(ctx, formatOf(format), art), type)
  },
  async promoFrame(lang: Lang, format: MediaFormatId, time: number) {
    await fontsReady()
    const art = await promoArt(lang)
    const timeline = promoTimeline(art.demo.split(/\s+/u).length)
    return draw(formatOf(format), (ctx) => paintPromoFrame(ctx, formatOf(format), art, timeline, time))
  },
  async prayerImage(lang: Lang, format: MediaFormatId, title: string, sentences: string[]) {
    await fontsReady()
    const art = await prayerArt(lang, title, sentences)
    return draw(formatOf(format), (ctx) => paintPrayerImage(ctx, formatOf(format), art))
  },
  async prayerFrame(lang: Lang, format: MediaFormatId, title: string, sentences: string[], time: number) {
    await fontsReady()
    const art = await prayerArt(lang, title, sentences)
    const timeline = prayerTimeline(sentences)
    return draw(formatOf(format), (ctx) => paintPrayerFrame(ctx, formatOf(format), art, timeline, time, new Map()))
  },
}

;(window as unknown as { teleoSocial: typeof api }).teleoSocial = api
