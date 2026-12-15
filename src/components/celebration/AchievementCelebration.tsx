import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { AchievementBadge } from '@/components/AchievementBadge'
import { Guardian } from '@/components/brand/Guardian'
import { Button } from '@/components/ui/Button'
import { ProgressBar } from '@/components/ui/Progress'
import { confettiPieces, seedOf, styleOf, type Celebration } from '@/domain/feedback/celebration'
import { achievementDescription, achievementName, achievementQuip, levelName, tierName } from '@/i18n/dynamic'
import { playAchievement, playLevelUp } from '@/lib/sound'

interface AchievementCelebrationProps {
  /** Shown one after another; may grow while open (the list is read again as it goes). */
  items: readonly Celebration[]
  /** Unlocked at once but not shown one by one: named on the last pop-up. */
  more: number
  /** The *Sounds* setting. */
  sounds: boolean
  /** Titles of texts, for achievements of one text. */
  textTitle?: (textId: string) => string | undefined
  /** Every pop-up seen, or skipped with Escape. */
  onDone: () => void
}

/** The medal's metal for a level: gold leaf. */
const metalOf = (item: Celebration) => (item.kind === 'level' ? 'var(--gold)' : `var(--tier-${item.tier})`)

/** Slowly turning rays in the medal's metal; `motion-safe` keeps them still under `prefers-reduced-motion`. */
function raysOf(metal: string): CSSProperties {
  return {
    background: `repeating-conic-gradient(from 0deg, color-mix(in oklab, ${metal} 26%, transparent) 0deg 8deg, transparent 8deg 20deg)`,
    maskImage: 'radial-gradient(closest-side, black, transparent)',
  }
}

/** Four-pointed stars twinkling round the medal: where they sit (% of the medal box) and when they light. */
const SPARKLES = [
  { left: '-8%', top: '12%', size: 18, delay: 0.2 },
  { left: '96%', top: '4%', size: 14, delay: 0.7 },
  { left: '104%', top: '62%', size: 20, delay: 1.1 },
  { left: '-14%', top: '70%', size: 12, delay: 1.5 },
  { left: '44%', top: '-16%', size: 16, delay: 0.45 },
  { left: '30%', top: '104%', size: 11, delay: 1.3 },
] as const

/**
 * The achievement pop-up (DECISIONS #167): the medal springs in with a gleam, confetti bursts in the medal's metal,
 * a run of bells rings by tier, the phone buzzes, the XP counts up and the next goal shows how close it is. Moves on
 * by itself (longer for a bigger medal), on a tap anywhere or on the button; Escape skips the rest.
 */
export function AchievementCelebration({ items, more, sounds, textTitle, onDone }: AchievementCelebrationProps) {
  const { t } = useTranslation()
  const [index, setIndex] = useState(0)
  const indexRef = useRef(0)
  const done = useRef(false)
  const onDoneRef = useRef(onDone)
  useLayoutEffect(() => {
    onDoneRef.current = onDone
  })
  const count = items.length
  const countRef = useRef(count)
  useLayoutEffect(() => {
    countRef.current = count
  })

  const finish = useCallback(() => {
    if (done.current) return
    done.current = true
    onDoneRef.current()
  }, [])

  /** Moves on from pop-up `from`; a stale timer or a second tap on the same pop-up does nothing. */
  const advanceFrom = useCallback(
    (from: number) => {
      if (done.current || indexRef.current !== from) return
      if (from + 1 >= countRef.current) return finish()
      indexRef.current = from + 1
      setIndex(from + 1)
    },
    [finish],
  )

  const item = items[Math.min(index, count - 1)]
  const seconds = item ? styleOf(item).seconds : 0

  useEffect(() => {
    if (!item) return
    if (sounds) {
      if (item.kind === 'level') playLevelUp()
      else playAchievement(item.tier)
    }
    navigator.vibrate?.([...styleOf(item).vibrate])
  }, [item, sounds])

  useEffect(() => {
    const timer = window.setTimeout(() => advanceFrom(index), seconds * 1000)
    return () => window.clearTimeout(timer)
  }, [index, seconds, advanceFrom])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [finish])

  if (!item) return null
  const last = index >= count - 1
  const metal = metalOf(item)
  const onButton = (event: MouseEvent) => {
    event.stopPropagation()
    advanceFrom(index)
  }

  return (
    // Escape and the button are the keyboard routes; the tap anywhere is a pointer shortcut.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="celebration-title"
      data-testid="achievement-celebration"
      onClick={() => advanceFrom(index)}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-paper/95 px-6 backdrop-blur-md animate-fade"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 size-[160vmax] -translate-x-1/2 -translate-y-1/2 motion-safe:animate-[spin_40s_linear_infinite]"
        style={raysOf(metal)}
      />
      <div key={item.key} className="relative flex w-full max-w-sm flex-col items-center gap-2.5 text-center">
        <Medal item={item} metal={metal} />
        <div aria-live="polite" className="flex flex-col items-center gap-1">
          <p className="text-sm font-bold tracking-[0.18em] text-gold-ink uppercase animate-rise [animation-delay:0.25s]">
            {item.kind === 'level' ? t('celebration.levelKicker') : t(`celebration.kicker.${item.tier}`)}
          </p>
          <h2 id="celebration-title" className="font-serif text-3xl leading-tight font-semibold text-balance text-ink animate-rise [animation-delay:0.35s]">
            {item.kind === 'level' ? t('celebration.level', { level: item.level }) : achievementName(t, item.ruleId)}
          </h2>
        </div>
        {item.kind === 'level' ? (
          <>
            <p className="font-serif text-2xl font-semibold text-gold-ink animate-rise [animation-delay:0.45s]">{levelName(t, item.level)}</p>
            <p className="text-base text-ink-soft animate-rise [animation-delay:0.55s]">{t('celebration.levelBody')}</p>
          </>
        ) : (
          <>
            <span className="rounded-full border border-line-strong bg-surface px-3 py-0.5 text-xs font-bold tracking-wide text-ink uppercase animate-pop-in [animation-delay:0.4s]">
              {tierName(t, item.tier)}
            </span>
            <p className="text-base text-ink animate-rise [animation-delay:0.45s]">
              {achievementDescription(t, item.ruleId, item.textId ? textTitle?.(item.textId) : undefined)}
            </p>
            <p className="font-serif text-lg text-ink-soft italic animate-rise [animation-delay:0.55s]">{achievementQuip(t, item.ruleId)}</p>
            <p className="tabular text-2xl font-bold text-gold-ink animate-pop-in [animation-delay:0.6s]">
              <CountUp value={item.xp} format={(xp) => t('celebration.xp', { xp })} />
            </p>
            {item.next && (
              <div className="w-full max-w-xs rounded-2xl border border-line bg-surface/85 px-4 py-3 text-left animate-rise [animation-delay:0.75s]">
                <p className="text-xs font-semibold tracking-wide text-ink-soft uppercase">{t('celebration.nextGoal')}</p>
                <p className="mt-0.5 font-serif text-base leading-tight font-semibold text-ink">{achievementName(t, item.next.ruleId)}</p>
                <div className="mt-2 flex items-center gap-2">
                  <ProgressBar
                    value={item.next.value}
                    max={item.next.threshold}
                    tone="gold"
                    label={t('celebration.nextGoal')}
                    className="h-1.5"
                  />
                  <span className="tabular shrink-0 text-xs text-ink-soft">
                    {t('celebration.nextProgress', { value: item.next.value, threshold: item.next.threshold })}
                  </span>
                </div>
              </div>
            )}
          </>
        )}
        {last && more > 0 && <p className="text-sm text-ink-soft">{t('celebration.more', { count: more })}</p>}
        <Button autoFocus onClick={onButton} className="mt-2">
          {last ? t('celebration.close') : t('celebration.next')}
        </Button>
        {count > 1 && <p className="tabular text-xs text-ink-faint">{t('celebration.step', { n: index + 1, of: count })}</p>}
      </div>
      {/* How long until it moves on by itself. */}
      <span
        key={`countdown-${item.key}`}
        aria-hidden
        className="pointer-events-none fixed inset-x-0 bottom-0 h-1 origin-left animate-countdown"
        style={{ background: metal, animationDuration: `${seconds}s` }}
      />
    </div>
  )
}

/** The medal (or, for a level, the Guardian) with its glow, gleam, sparkles and burst of confetti. */
function Medal({ item, metal }: { item: Celebration; metal: string }) {
  const pieces = useMemo(() => confettiPieces(styleOf(item).confetti, seedOf(item.key)), [item])
  const colors = [metal, 'var(--gold)', 'var(--lapis)', 'var(--leaf)', 'var(--cinnabar)'] as const
  return (
    <div className="relative mb-1 size-36">
      <span
        aria-hidden
        className="absolute -inset-8 rounded-full motion-safe:animate-glow"
        style={{ background: `radial-gradient(closest-side, color-mix(in oklab, ${metal} 60%, transparent), transparent)` }}
      />
      <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2">
        {pieces.map((piece, i) => {
          const width = piece.shape === 'strip' ? piece.size * 0.45 : piece.size
          const height = piece.shape === 'strip' ? piece.size * 1.5 : piece.shape === 'leaf' ? piece.size * 0.7 : piece.size
          const style = {
            '--dx': `${piece.dx}px`,
            '--dy': `${piece.dy}px`,
            '--rot': `${piece.rotate}deg`,
            width,
            height,
            marginLeft: -width / 2,
            marginTop: -height / 2,
            background: colors[piece.color],
            borderRadius: piece.shape === 'dot' ? '9999px' : piece.shape === 'leaf' ? '0 80% 0 80%' : '2px',
            animationDelay: `${0.15 + piece.delay}s`,
            animationDuration: `${piece.duration}s`,
          } as CSSProperties
          return <span key={i} className="absolute top-0 left-0 animate-confetti" style={style} />
        })}
      </span>
      <div className="relative size-full animate-medal-pop">
        {item.kind === 'level' ? (
          <Guardian mood="celebrate" size={144} decorative />
        ) : (
          <span className="relative block size-full overflow-hidden rounded-full">
            <AchievementBadge tier={item.tier} className="size-full" />
            <span aria-hidden className="absolute inset-y-0 left-0 w-1/3 bg-linear-to-r from-transparent via-white/75 to-transparent animate-shine" />
          </span>
        )}
      </div>
      {SPARKLES.map((sparkle) => (
        <svg
          key={`${sparkle.left}${sparkle.top}`}
          aria-hidden
          viewBox="0 0 24 24"
          className="pointer-events-none absolute animate-twinkle"
          style={{ left: sparkle.left, top: sparkle.top, width: sparkle.size, height: sparkle.size, animationDelay: `${sparkle.delay}s` }}
        >
          <path d="M12 0c.6 6.2 5.8 11.4 12 12-6.2.6-11.4 5.8-12 12-.6-6.2-5.8-11.4-12-12C6.2 11.4 11.4 6.2 12 0z" fill="var(--gold)" />
        </svg>
      ))}
    </div>
  )
}

/** A number counting up from 0 as the pop-up opens (written straight to the DOM: no re-render per frame). */
function CountUp({ value, format }: { value: number; format: (value: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const formatRef = useRef(format)
  useLayoutEffect(() => {
    formatRef.current = format
  })
  useEffect(() => {
    const element = ref.current
    if (!element || typeof window.requestAnimationFrame !== 'function') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const ms = 900
    const start = performance.now() + 600
    let frame = 0
    const tick = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - start) / ms))
      element.textContent = formatRef.current(Math.round(value * (1 - (1 - progress) ** 3)))
      if (progress < 1) frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [value])
  return <span ref={ref}>{format(value)}</span>
}
