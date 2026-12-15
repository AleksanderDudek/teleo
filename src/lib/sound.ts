import { achievementNotes, levelUpNotes } from '@/domain/feedback/celebration'
import { chimeNotes, type ChimeKind, type ChimeNote } from '@/domain/feedback/chime'
import { FANFARE_TIMING, fanfareNotes, type FanfarePlan } from '@/domain/feedback/fanfare'
import type { Tier } from '@/domain/types'

let context: AudioContext | null = null

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || typeof window.AudioContext !== 'function') return null
  context ??= new window.AudioContext()
  return context
}

/**
 * Browsers start audio suspended until a user gesture. Call from a tap (the microphone button) so the
 * first chime of a hands-free session is not lost.
 */
export function unlockAudio(): void {
  const ctx = audio()
  if (ctx?.state === 'suspended') void ctx.resume().catch(() => {})
}

/** Rings synthesized bells; silent when the page is hidden or audio is unavailable; never throws. */
function ring(notes: readonly ChimeNote[]): void {
  try {
    const ctx = audio()
    if (!ctx || document.visibilityState === 'hidden') return
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    const start = ctx.currentTime + 0.01
    for (const n of notes) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = n.frequency
      const t0 = start + n.delay
      // A bell: near-instant attack, long exponential decay.
      gain.gain.setValueAtTime(0.0001, t0)
      gain.gain.exponentialRampToValueAtTime(n.gain, t0 + 0.008)
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + n.duration)
      osc.connect(gain).connect(ctx.destination)
      osc.start(t0)
      osc.stop(t0 + n.duration + 0.05)
    }
  } catch {
    // Audio is a nicety; a failing AudioContext must never interrupt a prayer.
  }
}

/** Plays a synthesized gold chime (no audio files: nothing to download or cache). */
export function playChime(kind: ChimeKind, step = 0): void {
  ring(chimeNotes(kind, step))
}

/** The medal's run and chord, bigger for a bigger tier (DECISIONS #167). */
export function playAchievement(tier: Tier): void {
  ring(achievementNotes(tier))
}

/** A new level. */
export function playLevelUp(): void {
  ring(levelUpNotes())
}

/** Decoded clips by URL; a failed load is forgotten, so the next fanfare tries again. */
const clips = new Map<string, Promise<AudioBuffer | null>>()

// Without a user gesture `resume()` may never settle; `null` lets the overlay fall back to the chime and its silent timer.
const RESUME_TIMEOUT_MS = 300

const soundUrl = (name: string) => `${import.meta.env.BASE_URL}sounds/${name}.mp3`

function loadClip(name: string): Promise<AudioBuffer | null> {
  const url = soundUrl(name)
  const cached = clips.get(url)
  if (cached) return cached
  const ctx = audio()
  if (!ctx) return Promise.resolve(null)
  const loading = fetch(url)
    .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(`HTTP ${response.status}`))))
    .then((bytes) => ctx.decodeAudioData(bytes))
    .catch(() => {
      clips.delete(url)
      return null
    })
  clips.set(url, loading)
  return loading
}

/** Fetches and decodes today's fanfare in the background, so it starts at once when the goal is met (#159). */
export function preloadFanfare(plan: FanfarePlan): void {
  void loadClip(plan.tune)
  void loadClip(plan.transition)
}

export interface FanfareHandle {
  /** Seconds from now until the music ends. */
  seconds: number
  /** Fades everything out (default 0.3 s); safe to call more than once. */
  stop: (fadeSeconds?: number) => void
}

/**
 * Plays the daily-goal fanfare: the harp, the brass call over it, then the day's music (DECISIONS #159). Resolves
 * `null` — nothing plays — when audio is unavailable, the page is hidden, the context will not resume or the music cannot be loaded. Never throws.
 */
export async function playFanfare(plan: FanfarePlan): Promise<FanfareHandle | null> {
  try {
    const ctx = audio()
    if (!ctx || document.visibilityState === 'hidden') return null
    const running = () => ctx.state === 'running'
    if (!running()) {
      await Promise.race([ctx.resume().catch(() => {}), new Promise((resolve) => setTimeout(resolve, RESUME_TIMEOUT_MS))])
      if (!running()) return null
    }
    const [tune, transition] = await Promise.all([loadClip(plan.tune), loadClip(plan.transition)])
    if (!tune) return null
    const master = ctx.createGain()
    master.connect(ctx.destination)
    const start = ctx.currentTime + 0.05
    const sources: AudioScheduledSourceNode[] = []
    const play = (buffer: AudioBuffer, at: number) => {
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.connect(master)
      source.start(at)
      sources.push(source)
    }
    if (transition) play(transition, start)
    sources.push(...brass(ctx, master, start + FANFARE_TIMING.brassAt))
    play(tune, start + FANFARE_TIMING.tuneAt)
    let stopped = false
    return {
      seconds: FANFARE_TIMING.tuneAt + tune.duration + 0.05,
      stop: (fadeSeconds = FANFARE_TIMING.fadeSeconds) => {
        if (stopped) return
        stopped = true
        try {
          const now = ctx.currentTime
          master.gain.setValueAtTime(master.gain.value, now)
          master.gain.linearRampToValueAtTime(0, now + fadeSeconds)
          for (const source of sources) source.stop(now + fadeSeconds + 0.02)
        } catch {
          // Already over, or the context is gone: nothing left to silence.
        }
      },
    }
  } catch {
    return null
  }
}

/** A warm synthesized brass: two slightly detuned saws through a low-pass, soft attack, short release. */
function brass(ctx: AudioContext, destination: AudioNode, at: number): OscillatorNode[] {
  const oscillators: OscillatorNode[] = []
  for (const n of fanfareNotes()) {
    const t0 = at + n.delay
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = Math.min(4000, n.frequency * 4)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, t0)
    gain.gain.exponentialRampToValueAtTime(n.gain, t0 + 0.04)
    gain.gain.setValueAtTime(n.gain, t0 + Math.max(0.05, n.duration - 0.12))
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + n.duration)
    filter.connect(gain).connect(destination)
    for (const detune of [-6, 6]) {
      const osc = ctx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.value = n.frequency
      osc.detune.value = detune
      osc.connect(filter)
      osc.start(t0)
      osc.stop(t0 + n.duration + 0.05)
      oscillators.push(osc)
    }
  }
  return oscillators
}
