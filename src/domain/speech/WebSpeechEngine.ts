import { isAndroidInAppBrowser } from '@/domain/install/platform'
import type { SpeechLang } from '@/domain/types'
import { SpeechError, type SpeechEngine, type SpeechErrorCode, type SpeechResult, type SpeechStartOptions } from './SpeechEngine'
import { bestTranscript, collapseCumulative, showsGrowth, transcriptAlternatives, type ResultSnapshot } from './transcript'
import {
  getPhraseCtor,
  getRecognitionCtor,
  reportsCumulativeResults,
  type AvailabilityStatus,
  type RecognitionCtorLike,
  type RecognitionLike,
  type RecognitionResultEventLike,
} from './webSpeechTypes'

export interface WebSpeechTimings {
  /** Quiet time after the last result that counts as "sentence finished". */
  silenceMs: number
  /** Tap mode: give up when nothing at all is heard for this long. */
  noSpeechMs: number
  /** Tap mode: hard cap for one utterance. */
  maxUtteranceMs: number
  /** Live mode: give up after this many consecutive restarts that heard nothing... */
  maxRapidRestarts: number
  /** ...and ended within this long after starting (a failing recogniser, not a phrase end). */
  rapidRestartMs: number
}

export const DEFAULT_TIMINGS: WebSpeechTimings = {
  silenceMs: 1500,
  noSpeechMs: 8000,
  maxUtteranceMs: 60_000,
  maxRapidRestarts: 3,
  rapidRestartMs: 1500,
}

const ERROR_CODES: Record<string, SpeechErrorCode> = {
  'not-allowed': 'permission-denied',
  'service-not-allowed': 'permission-denied',
  'audio-capture': 'no-microphone',
  network: 'network',
  'language-not-supported': 'language-not-supported',
}

interface Session {
  options: SpeechStartOptions
  recognition: RecognitionLike
  /** Recognition runs on the device (where Chrome offers contextual biasing). */
  onDevice: boolean
  startedAt: number
  results: ResultSnapshot[]
  stopping: boolean
  onEnded?: () => void
  /** Rejects the pending `start()` (abort before the browser confirmed the start). */
  failStart?: (error: SpeechError) => void
  /** When the current recognition (re)started and whether it heard anything since. */
  runStartedAt: number
  heardSinceStart: boolean
  rapidRestarts: number
  /** Silence / nothing-heard timers (re-armed on every result). */
  timers: Set<ReturnType<typeof setTimeout>>
  /** Tap mode: hard cap for the whole utterance (never re-armed). */
  maxTimer?: ReturnType<typeof setTimeout>
  /** Tap mode: the recogniser refused phrases after it had started; its end starts it again, once, without them. */
  restartWithoutPhrases?: boolean
}

/** Hypotheses asked for: the matcher scores each and keeps the best (DECISIONS #147). */
const MAX_ALTERNATIVES = 5

/**
 * Web Speech API engine (spec §5.2): Chrome/Edge/Safari. Continuous recognition
 * with interim results and 5 alternatives, a silence timer for sentence ends,
 * transparent restarts in live mode, on-device recognition when available, and
 * there contextual biasing toward the sentence being said (DECISIONS #147).
 */
export class WebSpeechEngine implements SpeechEngine {
  readonly id = 'webspeech' as const
  readonly #timings: WebSpeechTimings
  readonly #scope: object
  /** The recogniser reports each utterance cumulatively (known from the user agent, or learnt from its results). */
  #cumulative: boolean
  /** An Android in-app browser: the recogniser is never touched. */
  readonly #blocked: boolean
  readonly #onDevice = new Map<SpeechLang, boolean>()
  #session: Session | null = null
  /** Identifies the `start()` call that is still checking on-device support. */
  #starting: object | null = null
  /** Set once a recogniser refused phrases (`phrases-not-supported`): never offered again on this page. */
  #phrasesRefused = false

  constructor(options: { timings?: Partial<WebSpeechTimings>; scope?: object; userAgent?: string } = {}) {
    this.#timings = { ...DEFAULT_TIMINGS, ...options.timings }
    this.#scope = options.scope ?? globalThis
    const userAgent = options.userAgent ?? globalThis.navigator?.userAgent ?? ''
    this.#cumulative = reportsCumulativeResults(userAgent)
    this.#blocked = isAndroidInAppBrowser(userAgent)
  }

  /**
   * Every use of the recogniser goes through here. In an Android in-app browser there is none to use: its
   * constructor exists, but `available()` takes the whole app down, no `catch` can help (DECISIONS #187).
   */
  #ctor(): RecognitionCtorLike | undefined {
    return this.#blocked ? undefined : getRecognitionCtor(this.#scope)
  }

  async isSupported(): Promise<boolean> {
    return this.#ctor() !== undefined
  }

  /** On-device status for a language, `undefined` when the browser cannot tell. */
  async onDeviceStatus(lang: SpeechLang): Promise<AvailabilityStatus | undefined> {
    const available = this.#ctor()?.available
    if (!available) return undefined
    try {
      return await available({ langs: [lang], processLocally: true })
    } catch {
      return undefined
    }
  }

  /** Downloads the on-device language pack (call from a user gesture). */
  async installOnDevice(lang: SpeechLang): Promise<boolean> {
    const install = this.#ctor()?.install
    if (!install) return false
    try {
      const ok = await install({ langs: [lang], processLocally: true })
      if (ok) this.#onDevice.set(lang, true)
      return ok
    } catch {
      return false
    }
  }

  async #prefersOnDevice(lang: SpeechLang): Promise<boolean> {
    const cached = this.#onDevice.get(lang)
    if (cached !== undefined) return cached
    const onDevice = (await this.onDeviceStatus(lang)) === 'available'
    this.#onDevice.set(lang, onDevice)
    return onDevice
  }

  async start(options: SpeechStartOptions): Promise<void> {
    if (this.#session || this.#starting) throw new SpeechError('busy')
    const Ctor = this.#ctor()
    if (!Ctor) throw new SpeechError('not-supported')
    const ticket = {}
    this.#starting = ticket
    const onDevice = await this.#prefersOnDevice(options.lang)
    if (this.#starting !== ticket) throw new SpeechError('aborted') // abort() while we were checking
    this.#starting = null
    const recognition = new Ctor()
    recognition.lang = options.lang
    recognition.continuous = true // a single-shot session cuts long sentences short (spec §5.2)
    recognition.interimResults = true
    recognition.maxAlternatives = MAX_ALTERNATIVES
    if (onDevice && 'processLocally' in recognition) recognition.processLocally = true
    this.#offerPhrases(recognition, options, onDevice)

    const session: Session = {
      options,
      recognition,
      onDevice,
      startedAt: Date.now(),
      results: [],
      stopping: false,
      runStartedAt: Date.now(),
      heardSinceStart: false,
      rapidRestarts: 0,
      timers: new Set(),
    }
    this.#session = session

    await new Promise<void>((resolve, reject) => {
      let started = false
      session.failStart = (error) => {
        if (started) return
        started = true
        reject(error)
      }
      recognition.onstart = () => {
        if (started) return
        started = true
        session.failStart = undefined
        resolve()
        if (!options.continuous) {
          this.#arm(session, 'noSpeech')
          session.maxTimer = setTimeout(() => {
            if (this.#session === session && !session.stopping) session.options.onSilence?.()
          }, this.#timings.maxUtteranceMs)
        }
      }
      recognition.onresult = (event) => this.#onResult(session, event)
      recognition.onerror = (event) => {
        if (event.error === 'phrases-not-supported') {
          // No contextual biasing here after all: listen without it, and never offer it again on this page.
          this.#phrasesRefused = true
          // Refused after the start (or on a live restart): the recogniser ends, and its end starts it again without them.
          if (started) {
            if (!options.continuous) session.restartWithoutPhrases = true
            return
          }
          started = true
          this.#teardown(session)
          this.start(options).then(resolve, reject)
          return
        }
        const code = ERROR_CODES[event.error]
        if (event.error === 'no-speech' || event.error === 'aborted') return // handled by onend
        const error = new SpeechError(code ?? 'unknown', event.message || event.error)
        if (!started) {
          this.#teardown(session)
          reject(error)
        } else if (code === 'permission-denied' || code === 'no-microphone') {
          this.#teardown(session)
          options.onError?.(error)
        } else {
          options.onError?.(error)
        }
      }
      recognition.onend = () => this.#onEnd(session)
      try {
        recognition.start()
      } catch (cause) {
        this.#teardown(session)
        reject(new SpeechError('busy', String(cause)))
      }
    })
  }

  /** Contextual biasing, where it can work: on-device recognition in a browser that has `SpeechRecognitionPhrase`. */
  #offerPhrases(recognition: RecognitionLike, options: SpeechStartOptions, onDevice: boolean) {
    const Phrase = getPhraseCtor(this.#scope)
    if (!onDevice || this.#phrasesRefused || !options.phrases || !Phrase || !('phrases' in recognition)) {
      if ('phrases' in recognition && recognition.phrases?.length) recognition.phrases = []
      return
    }
    try {
      recognition.phrases = options.phrases().map(({ phrase, boost }) => new Phrase(phrase, Math.min(Math.max(boost, 0), 10)))
    } catch {
      recognition.phrases = [] // a phrase the browser will not take: listen without them
    }
  }

  #arm(session: Session, kind: 'silence' | 'noSpeech') {
    const ms = kind === 'silence' ? (session.options.silenceMs ?? this.#timings.silenceMs) : this.#timings.noSpeechMs
    const timer = setTimeout(() => {
      session.timers.delete(timer)
      if (this.#session === session && !session.stopping) session.options.onSilence?.()
    }, ms)
    session.timers.add(timer)
    return timer
  }

  #onResult(session: Session, event: RecognitionResultEventLike) {
    if (this.#session !== session) return
    const snapshots: ResultSnapshot[] = []
    for (let i = 0; i < event.results.length; i++) {
      const result = event.results[i]
      if (!result) continue
      const alternatives: string[] = []
      for (let k = 0; k < result.length; k++) {
        const alt = result[k]
        if (alt) alternatives.push(alt.transcript)
      }
      snapshots.push({ alternatives, isFinal: result.isFinal })
    }
    // Chrome on Android with "Desktop site" on hides Android from the user agent: tell by the results themselves.
    if (!this.#cumulative && showsGrowth(snapshots)) this.#cumulative = true
    session.results = this.#cumulative ? collapseCumulative(snapshots) : snapshots
    session.heardSinceStart = true
    // Any speech cancels the "nothing heard" timer; the silence timer restarts on every result.
    for (const timer of session.timers) clearTimeout(timer)
    session.timers.clear()
    this.#arm(session, 'silence')
    const text = bestTranscript(session.results)
    const others = transcriptAlternatives(session.results).filter((alternative) => alternative !== text)
    session.options.onTranscript?.(text, session.results.every((r) => r.isFinal), others)
  }

  #onEnd(session: Session) {
    if (this.#session !== session) return
    if (session.stopping) {
      session.onEnded?.()
      return
    }
    if (session.options.continuous) {
      // The browser ended recognition on its own (phrase end on iOS, time limit, network blip):
      // resume listening. Only quick ends that heard nothing count as failures.
      const now = Date.now()
      const rapid = !session.heardSinceStart && now - session.runStartedAt < this.#timings.rapidRestartMs
      session.rapidRestarts = rapid ? session.rapidRestarts + 1 : 0
      if (session.rapidRestarts < this.#timings.maxRapidRestarts) {
        session.results = []
        session.runStartedAt = now
        session.heardSinceStart = false
        session.options.onRestart?.()
        // The speaker has moved on since the last start: expect what comes now.
        this.#offerPhrases(session.recognition, session.options, session.onDevice)
        try {
          session.recognition.start()
          return
        } catch {
          // fall through to the error below
        }
      }
      this.#teardown(session)
      session.options.onError?.(new SpeechError('network', 'Speech recognition stopped repeatedly'))
      return
    }
    if (session.restartWithoutPhrases && !session.heardSinceStart) {
      session.restartWithoutPhrases = false
      this.#offerPhrases(session.recognition, session.options, session.onDevice)
      try {
        session.recognition.start()
        return
      } catch {
        // fall through: report it as silence
      }
    }
    // Tap mode: recognition ended before we asked (e.g. "no-speech"); report it as silence.
    session.options.onSilence?.()
  }

  async stop(): Promise<SpeechResult> {
    const session = this.#session
    if (!session) return { alternatives: [], durationMs: 0, engine: this.id }
    session.stopping = true
    for (const timer of session.timers) clearTimeout(timer)
    session.timers.clear()
    if (session.maxTimer) clearTimeout(session.maxTimer)
    await new Promise<void>((resolve) => {
      const fallback = setTimeout(() => {
        session.recognition.abort()
        resolve()
      }, 2500)
      session.onEnded = () => {
        clearTimeout(fallback)
        resolve()
      }
      try {
        session.recognition.stop()
      } catch {
        clearTimeout(fallback)
        resolve()
      }
    })
    const result: SpeechResult = {
      alternatives: transcriptAlternatives(session.results),
      durationMs: Date.now() - session.startedAt,
      engine: this.id,
    }
    this.#teardown(session)
    return result
  }

  abort(): void {
    this.#starting = null
    const session = this.#session
    if (!session) return
    session.stopping = true
    session.failStart?.(new SpeechError('aborted'))
    this.#teardown(session)
    try {
      session.recognition.abort()
    } catch {
      // already stopped
    }
  }

  #teardown(session: Session) {
    for (const timer of session.timers) clearTimeout(timer)
    session.timers.clear()
    if (session.maxTimer) clearTimeout(session.maxTimer)
    session.recognition.onresult = null
    session.recognition.onerror = null
    session.recognition.onstart = null
    if (this.#session === session) this.#session = null
  }
}
