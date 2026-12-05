import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createLiveTracker, type LiveEvent, type LiveTracker } from '@/domain/live/liveTracker'
import { MID_SENTENCE_HOLD_MS } from '@/domain/live/pauses'
import type { LiveProgress, MatchResult } from '@/domain/matcher'
import { SpeechError, type BiasPhrase, type SpeechEngine, type SpeechErrorCode } from '@/domain/speech/SpeechEngine'
import { SPEECH_LANG, type Lang } from '@/domain/types'

export interface LiveSentence {
  entryIndex: number
  source: string
  lang: Lang
  /** Coverage the sentence needs now (its rung of the coverage ladder). */
  threshold: number
  /** Gentle checking: words of one's own pass (DECISIONS #146). */
  gentle: boolean
}

interface LiveSessionOptions {
  engine: SpeechEngine | null
  /** Sentence expected now; `null` when the session is over. */
  target: LiveSentence | null
  /** What the speaker is about to say — this sentence and the next ones — read when recognition (re)starts (#147). */
  phrases?: readonly BiasPhrase[]
  /** Resolves once the attempt is stored; the next target arrives through `target`. */
  onVerdict: (entryIndex: number, result: MatchResult, durationMs: number) => Promise<void>
}

export type LivePhase = 'idle' | 'starting' | 'listening'

/**
 * Live mode controller: ONE continuous recognition for the whole session, a
 * LiveTracker deciding sentence by sentence, verdicts recorded strictly in order.
 * Restarts recognition only when the language of the expected sentence changes.
 */
export function useLiveSession({ engine, target, phrases, onVerdict }: LiveSessionOptions) {
  const [phase, setPhase] = useState<LivePhase>('idle')
  const [progress, setProgress] = useState<LiveProgress | null>(null)
  const [error, setError] = useState<SpeechErrorCode | null>(null)
  const tracker = useRef<LiveTracker | null>(null)
  const listeningLang = useRef<Lang | null>(null)
  const targetRef = useRef(target)
  const phrasesRef = useRef(phrases)
  const verdict = useRef(onVerdict)
  const queue = useRef<Promise<void>>(Promise.resolve())
  const sentenceStartedAt = useRef(0)
  const phaseRef = useRef<LivePhase>('idle')
  /** A short pause in the middle of a sentence: settle it only if the quiet lasts (DECISIONS #123). */
  const hold = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const clearHold = () => {
    clearTimeout(hold.current)
    hold.current = undefined
  }

  useLayoutEffect(() => {
    verdict.current = onVerdict
    targetRef.current = target
    phrasesRef.current = phrases
  })

  const setPhaseBoth = (next: LivePhase) => {
    phaseRef.current = next
    setPhase(next)
  }

  const handleRef = useRef<(events: LiveEvent[]) => void>(() => {})
  const handle = useCallback((events: LiveEvent[]) => {
    for (const event of events) {
      if (event.type === 'progress') {
        setProgress(event.progress)
        continue
      }
      clearHold()
      if (event.type === 'holding') {
        const live = tracker.current
        hold.current = setTimeout(() => {
          hold.current = undefined
          if (live && tracker.current === live) handleRef.current(live.pause('long'))
        }, MID_SENTENCE_HOLD_MS)
        continue
      }
      setProgress(null)
      const duration = Date.now() - sentenceStartedAt.current
      sentenceStartedAt.current = Date.now()
      const { entryIndex, result } = event
      // Verdicts must reach storage in the order they were spoken.
      queue.current = queue.current
        .then(() => verdict.current(entryIndex, result, duration))
        .catch((cause: unknown) => {
          console.error('[teleo] recording a live verdict failed', cause)
          // Nothing was stored: keep listening for the same sentence instead of going silent.
          const live = tracker.current
          if (live) handleRef.current(live.setTarget(targetRef.current))
        })
    }
  }, [])
  useLayoutEffect(() => {
    handleRef.current = handle
  })

  const stop = useCallback(() => {
    clearHold()
    engine?.abort()
    tracker.current = null
    listeningLang.current = null
    setProgress(null)
    setPhaseBoth('idle')
  }, [engine])

  const start = useCallback(async () => {
    const current = targetRef.current
    if (!engine || !current || phaseRef.current !== 'idle') return
    setError(null)
    setPhaseBoth('starting')
    const liveTracker = createLiveTracker({ lang: current.lang })
    tracker.current = liveTracker
    let heard = ''
    listeningLang.current = current.lang
    try {
      await engine.start({
        lang: SPEECH_LANG[current.lang],
        continuous: true,
        phrases: () => phrasesRef.current ?? [],
        onTranscript: (text, _isFinal, alternatives) => {
          if (tracker.current !== liveTracker) return
          // New words: the speaker went on, so whatever the pause was waiting for is being said. The same words
          // again (the recogniser finalising them after the pause) leave the wait running.
          if (text !== heard) clearHold()
          heard = text
          handle(liveTracker.update(text, alternatives))
        },
        onSilence: () => tracker.current === liveTracker && handle(liveTracker.pause()),
        onRestart: () => {
          heard = ''
          liveTracker.reset()
        },
        onError: (e) => {
          setError(e.code)
          stop()
        },
      })
      setPhaseBoth('listening')
      sentenceStartedAt.current = Date.now()
      handle(liveTracker.setTarget(targetRef.current))
    } catch (e) {
      tracker.current = null
      const code = e instanceof SpeechError ? e.code : 'unknown'
      if (code !== 'aborted') setError(code)
      setPhaseBoth('idle')
    }
  }, [engine, handle, stop])

  // A new expected sentence — or the same one on a lower rung after a rejection: check the words
  // already heard (spill-over, a fresh start after a slip) right away.
  const targetKey = target ? `${target.entryIndex}\u0000${target.source}\u0000${target.threshold}\u0000${target.gentle}` : ''
  useEffect(() => {
    const live = tracker.current
    if (!live) return
    const next = targetRef.current
    if (next && listeningLang.current && next.lang !== listeningLang.current) {
      // Speech recognition listens in one language: restart for a sentence in the other one.
      stop()
      void start()
      return
    }
    sentenceStartedAt.current = Date.now()
    clearHold()
    handle(live.setTarget(next))
  }, [targetKey, handle, start, stop])

  const discard = useCallback(() => tracker.current?.discard(), [])

  // Release the microphone (and a pending hold) when the player goes away.
  useEffect(
    () => () => {
      clearHold()
      engine?.abort()
    },
    [engine],
  )

  return { phase, progress, error, start, stop, discard }
}
