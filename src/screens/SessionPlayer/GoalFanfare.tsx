import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Guardian } from '@/components/brand/Guardian'
import { Button } from '@/components/ui/Button'
import { FANFARE_TIMING, fanfarePlan } from '@/domain/feedback/fanfare'
import { XP_RULES } from '@/domain/gamification'
import { fanfareQuip } from '@/i18n/dynamic'
import { playChime, playFanfare, type FanfareHandle } from '@/lib/sound'

interface GoalFanfareProps {
  /** Days with the goal met, today included: picks the music, the transition and the line. */
  goalDays: number
  /** The *Sounds* setting. */
  sounds: boolean
  onClose: () => void
}

/** Slowly turning gilt rays; `motion-safe` keeps them still under `prefers-reduced-motion`. */
const RAYS = {
  background: 'repeating-conic-gradient(from 0deg, color-mix(in oklab, var(--gold) 22%, transparent) 0deg 8deg, transparent 8deg 20deg)',
  maskImage: 'radial-gradient(closest-side, black, transparent)',
} as const

/**
 * The daily-goal celebration (DECISIONS #159): rays, *Hallelujah*, the day's music. Closes on *Amen*, a tap
 * anywhere, Escape, or by itself a second after the music ends.
 */
export function GoalFanfare({ goalDays, sounds, onClose }: GoalFanfareProps) {
  const { t } = useTranslation()
  const handle = useRef<FanfareHandle | null>(null)
  const closed = useRef(false)
  const onCloseRef = useRef(onClose)
  useLayoutEffect(() => {
    onCloseRef.current = onClose
  })

  const close = useCallback(() => {
    if (closed.current) return
    closed.current = true
    handle.current?.stop()
    onCloseRef.current()
  }, [])

  useEffect(() => {
    let cancelled = false
    let timer: number | undefined
    void (async () => {
      const playing = sounds ? await playFanfare(fanfarePlan(goalDays)) : null
      // StrictMode (and a quick close) may have ended this effect while the music was loading.
      if (cancelled) {
        playing?.stop(0)
        return
      }
      handle.current = playing
      if (!playing && sounds) playChime('goal')
      const seconds = playing ? playing.seconds : FANFARE_TIMING.silentSeconds
      timer = window.setTimeout(close, (seconds + FANFARE_TIMING.lingerSeconds) * 1000)
    })()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    // The page went to the background: silence the music; the microphone stays off until the overlay closes.
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') handle.current?.stop()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      handle.current?.stop()
      handle.current = null
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [goalDays, sounds, close])

  return (
    // Escape and the Amen button are the keyboard routes; the backdrop tap is a pointer shortcut.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="goal-fanfare-title"
      data-testid="goal-fanfare"
      onClick={close}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-paper/95 px-6 backdrop-blur-md animate-fade"
    >
      <div aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 size-[160vmax] -translate-x-1/2 -translate-y-1/2 motion-safe:animate-[spin_40s_linear_infinite]" style={RAYS} />
      <div className="relative flex max-w-sm flex-col items-center gap-4 text-center animate-rise">
        <Guardian mood="celebrate" size={132} decorative />
        <h2 id="goal-fanfare-title" className="font-serif text-3xl font-semibold text-ink">
          {t('fanfare.title')}
        </h2>
        <p className="tabular text-xl font-bold text-gold-ink">{t('fanfare.xp', { xp: XP_RULES.dailyGoal })}</p>
        <p className="font-serif text-lg text-ink-soft italic">{fanfareQuip(t, goalDays)}</p>
        <Button autoFocus onClick={close}>
          {t('fanfare.close')}
        </Button>
      </div>
    </div>
  )
}
