import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/icons/Icon'
import { APP_URL } from '@/components/support/links'
import { toast } from '@/stores/ui'
import { ShareKitDialog } from './ShareAppBanner'
import { systemShare } from './shareSheet'

/**
 * The share ribbon (DECISIONS #153): a thin band under the support ribbon on every screen outside a session and a form.
 * The band itself sends Teleo through the phone's share sheet (an invitation and the address, copied where there is
 * none); *Materials* opens the ready description, pictures and films. One line, two taps, nothing to dismiss.
 */
export function ShareStrip() {
  const { t } = useTranslation()
  const [kitOpen, setKitOpen] = useState(false)

  const recommend = async () => {
    const result = await systemShare({ title: 'Teleo', text: t('shareApp.text'), url: APP_URL })
    if (result === 'copied') toast({ kind: 'success', title: t('share.copied') })
    else if (result === 'unsupported') toast({ kind: 'error', title: t('share.unsupported') })
  }

  return (
    <div className="share-strip sticky top-[calc(env(safe-area-inset-top,0px)+var(--strip-h))] z-30 select-none">
      <div className="mx-auto flex h-(--share-h) max-w-2xl items-center gap-2 px-4">
        <button
          type="button"
          onClick={() => void recommend()}
          className="flex h-full min-w-0 flex-1 items-center justify-center gap-2.5 font-semibold text-primary"
        >
          <Icon name="share-network" size={20} />
          <span className="truncate">{t('shareApp.strip')}</span>
        </button>
        <button
          type="button"
          onClick={() => setKitOpen(true)}
          aria-haspopup="dialog"
          className="relative inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line-strong px-3 py-1 text-sm font-semibold text-ink-soft before:absolute before:-inset-y-2 before:inset-x-0 hover:text-ink"
        >
          <Icon name="film-strip" size={16} />
          {t('shareApp.stripKit')}
        </button>
      </div>
      <ShareKitDialog open={kitOpen} onClose={() => setKitOpen(false)} />
    </div>
  )
}
