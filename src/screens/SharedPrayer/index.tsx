import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { builtinSegments, builtinTextId, loadBuiltinTexts } from '@/content'
import { Icon } from '@/components/icons/Icon'
import { ArchFrame } from '@/components/ui/ArchFrame'
import { Button, ButtonLink } from '@/components/ui/Button'
import { db } from '@/db/schema'
import { decodeOwnPrayer, parseSharedPrayer, type OwnPrayer, type SharedPrayerRef } from '@/domain/share/prayerLink'
import type { TextType } from '@/domain/types'
import { rememberReturn } from '@/lib/returnTo'
import { addSharedPrayer } from '@/services/texts'
import { useSettingsStore } from '@/stores/settings'
import { toast } from '@/stores/ui'

interface Preview {
  title: string
  type: TextType
  sentences: string[]
  note?: string
  /** An own prayer travels whole and is added; a library prayer is already in every Teleo. */
  own?: OwnPrayer
}

function Message({ text }: { text: string }) {
  const { t } = useTranslation()
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-6 text-center">
      <p className="text-xl">{text}</p>
      <ButtonLink to="/">{t('errors.home')}</ButtonLink>
    </main>
  )
}

/**
 * A prayer opened from a shared link (DECISIONS #149). A library prayer one already has opens at once; otherwise the
 * prayer is shown in full, with *Add to my prayers* (an own prayer) or *Start with Teleo* (a first visit, which comes
 * back here after onboarding). Reachable before onboarding, like a friend's card.
 */
export default function SharedPrayer() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const [params] = useSearchParams()
  const onboarded = useSettingsStore((s) => s.app.onboardingCompleted)
  const form = useSettingsStore((s) => s.app.grammaticalForm)
  const ref = useMemo(() => parseSharedPrayer(params), [params])
  const builtinKey = ref?.kind === 'builtin' ? ref.key : undefined
  // The preview belongs to the link it was read from: another link (a new hash) shows nothing until its own is read.
  const [loaded, setLoaded] = useState<{ ref: SharedPrayerRef; preview: Preview | null } | undefined>(undefined)
  const preview = loaded && loaded.ref === ref ? loaded.preview : undefined
  const [busy, setBusy] = useState(false)
  // The library is written in the background after start-up: the row may appear a moment later.
  const row = useLiveQuery(async () => (builtinKey ? ((await db.texts.get(builtinTextId(builtinKey))) ?? null) : null), [builtinKey])

  useEffect(() => {
    if (!ref) return
    let live = true
    const show = (value: Preview | null) => live && setLoaded({ ref, preview: value })
    if (ref.kind === 'own') void decodeOwnPrayer(ref.code).then((prayer) => show(prayer && { ...prayer, own: prayer }))
    else
      void loadBuiltinTexts().then(
        (defs) => {
          const def = defs.find((candidate) => candidate.key === ref.key)
          show(def ? { title: def.title, type: def.type, note: def.note, sentences: builtinSegments(def, form) } : null)
        },
        () => show(null),
      )
    return () => {
      live = false
    }
  }, [ref, form])

  if (!ref) return <Message text={t('sharedPrayer.invalid')} />
  if (onboarded && row) return <Navigate to={`/library/${encodeURIComponent(row.id)}`} replace />
  if (preview === null) return <Message text={ref.kind === 'own' ? t('sharedPrayer.invalid') : t('sharedPrayer.notFound')} />
  if (preview === undefined) return null

  const start = () => {
    rememberReturn(`${pathname}${search}`)
    navigate('/onboarding')
  }

  const add = async (prayer: OwnPrayer) => {
    setBusy(true)
    try {
      const { text, added } = await addSharedPrayer(prayer)
      toast({ kind: added ? 'success' : 'info', title: added ? t('sharedPrayer.added') : t('sharedPrayer.already') })
      navigate(`/library/${encodeURIComponent(text.id)}`, { replace: true })
    } catch {
      toast({ kind: 'error', title: t('errors.title'), body: t('errors.body') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col px-6 pt-[max(env(safe-area-inset-top),2rem)] pb-12">
      <ArchFrame glow className="px-5 pt-7 pb-6 text-center">
        <Icon name="hands-praying" size={44} tone="gilded" className="mx-auto" />
        <p className="rubric mt-3">{t('sharedPrayer.rubric')}</p>
        <h1 className="mt-1 text-3xl leading-tight font-semibold">{preview.title}</h1>
        <p className="mt-1 text-sm font-semibold text-gold-ink">{t(`textTypes.${preview.type}`)}</p>
        <p className="mt-3 text-ink-soft">{t('sharedPrayer.lead')}</p>
      </ArchFrame>

      <div className="mt-6 flex flex-col gap-2">
        {!onboarded ? (
          <>
            <Button size="lg" icon="mic-halo" onClick={start}>
              {t('sharedPrayer.start')}
            </Button>
            <p className="text-center text-sm text-ink-soft">{t('sharedPrayer.startHint')}</p>
          </>
        ) : preview.own ? (
          <Button size="lg" icon="plus" disabled={busy} onClick={() => preview.own && void add(preview.own)}>
            {t('sharedPrayer.add')}
          </Button>
        ) : (
          // A library prayer not written to this device yet: the screen opens it as soon as it is.
          <Button size="lg" icon="book-open-text" disabled>
            {t('sharedPrayer.open')}
          </Button>
        )}
      </div>

      {preview.note && (
        <section className="mt-6 rounded-2xl bg-sunk px-5 py-4 text-sm leading-relaxed">
          {preview.note.split('\n\n').map((paragraph, index) => (
            <p key={index} className="mt-2 first:mt-0">
              {paragraph}
            </p>
          ))}
        </section>
      )}

      <section aria-labelledby="shared-sentences" className="mt-6">
        <h2 id="shared-sentences" className="mb-3 text-xs font-semibold tracking-wide text-ink-soft uppercase">
          {t('sharedPrayer.sentences')}
        </h2>
        <ol className="card divide-y divide-line p-0">
          {preview.sentences.map((sentence, index) => (
            <li key={index} className="flex gap-4 px-5 py-3.5">
              <span className="tabular mt-1 w-5 shrink-0 text-right text-sm font-bold text-gold-ink">{index + 1}</span>
              <p className="font-serif text-lg leading-snug text-ink">{sentence}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  )
}
