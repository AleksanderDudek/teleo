import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBlocker, useNavigate, useParams } from 'react-router'
import { Guardian } from '@/components/brand/Guardian'
import { Icon } from '@/components/icons/Icon'
import { AchievementCelebration } from '@/components/celebration/AchievementCelebration'
import { HowWeCount } from '@/components/speech/HowWeCount'
import { MicButton } from '@/components/speech/MicButton'
import { guardianLine, resultMessage } from '@/components/speech/resultMessage'
import { SpeechPrivacyDialog } from '@/components/speech/SpeechPrivacyDialog'
import { pointsToSpeechSettings } from '@/components/speech/speechErrors'
import { SpeechSettingsLink } from '@/components/speech/SpeechSettingsLink'
import { isIosStandalone } from '@/components/speech/vendor'
import { Button, ButtonLink, IconButton } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { ProgressBar } from '@/components/ui/Progress'
import { goldenMultiplier } from '@/domain/gamification'
import { celebrationQueue, type CelebrationQueue } from '@/domain/feedback/celebration'
import { fanfarePlan } from '@/domain/feedback/fanfare'
import { utteranceSilenceMs } from '@/domain/live/pauses'
import { buildDiff, coverageNeeded, evaluate, type DiffPart, type MatchResult } from '@/domain/matcher'
import { firstTryCombo } from '@/domain/session'
import { clockLabel, type OwnWordsLimits } from '@/domain/session/ownWordsTimer'
import { biasPhrases } from '@/domain/speech/phrases'
import type { SpeechResult } from '@/domain/speech/SpeechEngine'
import { countWords } from '@/domain/text/countWords'
import { isOwnWords, ownWordsPrompt } from '@/domain/text/ownWords'
import { SPEECH_LANG, type EngineId } from '@/domain/types'
import { useOnline } from '@/hooks/useOnline'
import { useSpaceKey } from '@/hooks/useSpaceKey'
import { useSpeechEngine } from '@/hooks/useSpeechEngine'
import { useTapCapture } from '@/hooks/useTapCapture'
import { useWakeLock } from '@/hooks/useWakeLock'
import { cn } from '@/lib/cn'
import { playChime, preloadFanfare, unlockAudio } from '@/lib/sound'
import { speak, stopSpeaking, ttsSupported } from '@/lib/tts'
import { finishRun, markHinted, pauseRun, PracticeError, recordAttempt, skipEntry } from '@/services/practice'
import { updateAppSettings } from '@/services/settings'
import { celebrate } from '@/stores/celebrations'
import { useAppSettings } from '@/stores/settings'
import { celebrationLines } from './celebrate'
import { GoalFanfare } from './GoalFanfare'
import { OwnWordsStage } from './OwnWordsStage'
import { repetitionLabel } from './repetition'
import { SegmentStage } from './SegmentStage'
import { useLiveSession, type LiveSentence } from './useLiveSession'
import { useOwnWordsTimer } from './useOwnWordsTimer'
import { usePlayerData, type PlayerData } from './usePlayerData'

const AUTO_LISTEN_DELAY_MS = 600

/** Smooth scrolling unless the user asked for less motion. */
const scrollBehavior = (): ScrollBehavior => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')
const SKIP_AFTER_FAILS = 3

/** One's own words count as said: nobody listened, so there is nothing to compare (DECISIONS #181). */
const OWN_WORDS_SAID: MatchResult = {
  accepted: true,
  coverage: 1,
  matched: 0,
  near: 0,
  missing: 0,
  extra: 0,
  wrong: 0,
  ops: [],
  bestAlternativeIndex: -1,
  sourceWords: 0,
  threshold: 0,
  reason: null,
  transcript: '',
}

export default function SessionPlayer() {
  const { runId } = useParams()
  const dayStartHour = useAppSettings().dayStartHour
  const data = usePlayerData(runId, dayStartHour)
  const { t } = useTranslation()
  if (data === undefined) return null
  if (data === null || data.run.plan.length === 0) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-6 text-center">
        <p className="text-xl">{t('player.notFound')}</p>
        <ButtonLink to="/">{t('errors.home')}</ButtonLink>
      </main>
    )
  }
  return <Player data={data} />
}

interface Feedback {
  entryIndex: number
  result: MatchResult
  diff: DiffPart[]
  message: string
}

/**
 * What celebrates on screen, and what to give back when it is over: the daily goal's fanfare first (DECISIONS #159),
 * then the achievement pop-ups (#167). The microphone waits meanwhile, as it does for listen-first.
 */
interface CelebrationState {
  /** Days with the goal met, today included, while the fanfare plays; cleared when it closes. */
  goalDays?: number
  /** Pop-ups after the fanfare (or alone). */
  queue: CelebrationQueue
  /** Live listening was on: start it again. */
  resumeLive: boolean
  /** Tap mode hands-free: listen for the next sentence. */
  resumeTap: boolean
}

function Player({ data }: { data: PlayerData }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const app = useAppSettings()
  const { run, segments, texts } = data
  const total = run.plan.length
  const finished = run.cursor >= total || run.status === 'completed'
  const index = Math.min(run.cursor, total - 1)
  const planEntry = run.plan[index]!
  const segment = segments.get(planEntry.segmentId)
  const text = texts.get(planEntry.textId)
  const lang = text?.lang ?? app.uiLang
  // Gentle checking needs 60 % on every try; strict climbs down the coverage ladder (90 → 80 → 70 %), DECISIONS #133.
  const failed = run.entries[index]?.attempts ?? 0
  const needed = coverageNeeded(failed, app.checking)
  // Gentle checking also lets words of one's own pass, and takes another form of a Polish word as said (#146).
  const gentle = app.checking === 'gentle'
  // The recogniser is told what comes: this sentence and the next two (DECISIONS #147).
  const phrases = useMemo(
    () =>
      biasPhrases(
        run.plan
          .slice(index, index + 3)
          .flatMap(({ segmentId }) => segments.get(segmentId)?.content ?? [])
          .filter((content) => !isOwnWords(content)),
      ),
    [run.plan, index, segments],
  )

  // A place for one's own words (DECISIONS #181): no microphone, a clock and a button instead.
  const ownWords = segment && !finished ? ownWordsPrompt(segment.content) : null
  // The moment an experiment adds is the day's last act: its button closes the prayer (DECISIONS #188).
  const closingMoment = ownWords !== null && !!run.experimentId && index === run.plan.length - 1
  const limits: OwnWordsLimits = { minSeconds: app.ownWordsMin, maxSeconds: app.ownWordsMax }

  const engineState = useSpeechEngine(SPEECH_LANG[lang])
  const engine = engineState.status === 'ready' ? engineState.engine : null
  const online = useOnline()
  const offlineWarning = !online && engine?.id === 'webspeech' && engineState.status === 'ready' && !engineState.onDevice
  // Live mode needs a streaming recogniser (Web Speech); others fall back to tap + auto-listen.
  const live = app.handsFree && engine?.id === 'webspeech'

  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [praiseKey, setPraiseKey] = useState(0)
  const [gain, setGain] = useState<{ xp: number; golden: boolean; combo: number; accuracy: number } | undefined>(undefined)
  const [unlockLines, setUnlockLines] = useState<string[]>([])
  const [askPrivacy, setAskPrivacy] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [hint, setHint] = useState(false)
  const [celebration, setCelebration] = useState<CelebrationState | null>(null)
  /** Read by callbacks that outlive a render (verdicts, timers). */
  const celebrationRef = useRef<CelebrationState | null>(null)
  /** The run ended while something celebrated: go to the summary once it is over. */
  const finishAfterCelebration = useRef(false)
  /** The microphone was on when a moment for own words began: it comes back after it. */
  const micWasOn = useRef(false)
  const finishingMoment = useRef(false)
  /** A moment is over and nothing celebrates: the microphone may open for the next sentence. */
  const micReturns = useRef(false)
  const [momentsDone, setMomentsDone] = useState(0)
  const spokenIndex = useRef(-1)
  const allowLeave = useRef(false)
  const finishing = useRef(false)
  const timers = useRef<number[]>([])
  useWakeLock(!finished)

  /** The scrolling middle of the screen (the sentence); the header and the controls stay put. */
  const scroller = useRef<HTMLElement>(null)
  const sentence = useRef<HTMLParagraphElement>(null)
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms))
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), [])

  const finish = useCallback(async () => {
    if (finishing.current) return
    finishing.current = true
    // What the end itself unlocked (sessions, a Bible reading, a course lesson) pops up over the summary (#167).
    const outcome = await finishRun(run.id)
    celebrate(celebrationQueue({ unlocked: outcome.unlocked, levelUp: outcome.levelUp }))
    allowLeave.current = true
    navigate(`/play/${run.id}/summary`, { replace: true })
  }, [navigate, run.id])

  /** Ends the run — after the celebration when one is on, which the summary would otherwise cut short. */
  const finishWhenCelebrated = async () => {
    if (celebrationRef.current) finishAfterCelebration.current = true
    else await finish()
  }

  // Today's fanfare is fetched while the goal is still ahead, so it starts at once (DECISIONS #159).
  useEffect(() => {
    if (app.sounds && !data.goalReachedToday) preloadFanfare(fanfarePlan(data.goalDays + 1))
  }, [app.sounds, data.goalReachedToday, data.goalDays])

  /** Stores a verdict; returns whether the session just reached its end. `resumeMic`: it was on before a moment. */
  const record = async (entryIndex: number, result: MatchResult, durationMs: number, engineId: EngineId, resumeMic = false): Promise<boolean> => {
    const outcome = await recordAttempt({ runId: run.id, entryIndex, evaluation: result, engine: engineId, durationMs })
    // Every achievement and a new level pop up (DECISIONS #167); switched off, they stay quiet lines as before.
    const popups = app.celebrations
    const queue = popups ? celebrationQueue({ unlocked: outcome.unlocked, levelUp: outcome.levelUp }) : { items: [], more: 0 }
    const lines = celebrationLines(outcome, t, { popups })
    if (lines.length > 0) {
      setUnlockLines(lines)
      later(() => setUnlockLines((current) => (current === lines ? [] : current)), 4500)
    }
    const goalDays = outcome.goalReached ? (outcome.goalDays ?? data.goalDays + 1) : undefined
    const celebrating = goalDays !== undefined || queue.items.length > 0
    if (celebrating) openCelebration(goalDays, queue, resumeMic)
    if (result.accepted) {
      // The pop-up rings and buzzes by itself.
      if (!celebrating) navigator.vibrate?.(35)
      setFeedback(null)
      const combo = firstTryCombo(outcome.run.entries, entryIndex)
      setGain({ xp: outcome.xpGained, golden: outcome.golden > 1, combo, accuracy: outcome.accuracy })
      if (!celebrating && app.sounds) playChime(outcome.levelUp ? 'goal' : outcome.textCompleted ? 'text' : 'sentence', Math.max(0, combo - 1))
      setPraiseKey((k) => k + 1)
      return outcome.run.cursor >= total
    }
    const source = segments.get(run.plan[entryIndex]!.segmentId)?.content ?? ''
    const entryLang = texts.get(run.plan[entryIndex]!.textId)?.lang ?? lang
    setFeedback({ entryIndex, result, diff: buildDiff(source, entryLang, result), message: resultMessage(result, t) })
    return false
  }

  // --- live mode --------------------------------------------------------------
  const liveTarget: LiveSentence | null = live && !finished && segment && ownWords === null ? { entryIndex: index, source: segment.content, lang, threshold: needed, gentle } : null
  const liveSession = useLiveSession({
    engine: live ? engine : null,
    target: liveTarget,
    phrases,
    onVerdict: async (entryIndex, result, durationMs) => {
      const ended = await record(entryIndex, result, durationMs, 'webspeech')
      if (ended) {
        liveSession.stop()
        await finishWhenCelebrated()
      }
    },
  })

  // --- tap mode ---------------------------------------------------------------
  const onTapResult = async (speech: SpeechResult) => {
    if (!segment || ownWords !== null) return
    const result = evaluate(segment.content, speech.alternatives, { lang, threshold: needed, gentle })
    if (result.reason === 'empty') {
      // Nothing was heard (accidental tap, microphone muted): tell the user, but it is not an attempt.
      setFeedback({ entryIndex: index, result, diff: buildDiff(segment.content, lang, result), message: resultMessage(result, t) })
      return
    }
    setBusy(true)
    try {
      const ended = await record(index, result, speech.durationMs, speech.engine)
      if (ended) await finishWhenCelebrated()
      else if (result.accepted && app.handsFree && !app.listenFirst && !celebrationRef.current) later(startTapUnlessMoment, AUTO_LISTEN_DELAY_MS)
    } finally {
      setBusy(false)
    }
  }
  const capture = useTapCapture({
    engine: live ? null : engine,
    lang: SPEECH_LANG[lang],
    silenceMs: utteranceSilenceMs(countWords(segment?.content ?? '')),
    phrases,
    onResult: (speech) => void onTapResult(speech),
  })

  const inMoment = useRef(ownWords !== null)
  useLayoutEffect(() => {
    inMoment.current = ownWords !== null
  })
  /** Hands-free tap mode listens for the next sentence — or, before a moment, once it is over. */
  const startTapUnlessMoment = () => {
    if (inMoment.current) micWasOn.current = true
    else void capture.start()
  }

  const listening = live ? liveSession.phase === 'listening' : capture.phase === 'listening'
  const starting = live ? liveSession.phase === 'starting' : capture.phase === 'starting'
  // Tap mode after the utterance: the engine is turning speech into text (Whisper takes seconds).
  const checking = !live && capture.phase === 'stopping'
  const speechError = live ? liveSession.error : capture.error

  const stopAll = () => {
    stopSpeaking()
    liveSession.stop()
    capture.cancel()
  }

  /**
   * The daily goal is met or something unlocked: pause the microphone as listen-first does, and celebrate (DECISIONS
   * #159, #167). A verdict that lands while a celebration is on adds its pop-ups to the end.
   */
  const openCelebration = (goalDays: number | undefined, queue: CelebrationQueue, resumeMic: boolean) => {
    const current = celebrationRef.current
    const state: CelebrationState = current
      ? { ...current, goalDays: current.goalDays ?? goalDays, queue: { items: [...current.queue.items, ...queue.items], more: current.queue.more + queue.more } }
      : {
          goalDays,
          queue,
          resumeLive: live && (resumeMic || liveSession.phase !== 'idle'),
          resumeTap: !live && app.handsFree && !app.listenFirst,
        }
    celebrationRef.current = state
    micWasOn.current = false // from here the celebration knows whether the microphone comes back
    spokenIndex.current = -1 // listen-first reads the next sentence once the celebration is over
    stopAll()
    setCelebration(state)
  }

  /** The fanfare is over: the pop-ups follow, if any. */
  const closeFanfare = () => {
    const state = celebrationRef.current
    if (state && state.queue.items.length > 0) {
      const next: CelebrationState = { ...state, goalDays: undefined }
      celebrationRef.current = next
      setCelebration(next)
      return
    }
    closeCelebration()
  }

  const closeCelebration = () => {
    const state = celebrationRef.current
    celebrationRef.current = null
    setCelebration(null)
    if (finishAfterCelebration.current) return void finish()
    // Never open the microphone in the background (the overlay may close by itself while the page is hidden).
    if (document.visibilityState === 'hidden') return
    if (ownWords !== null) {
      micWasOn.current = !!state && (state.resumeLive || state.resumeTap)
      return
    }
    if (state?.resumeLive) void liveSession.start()
    else if (state?.resumeTap) later(startTapUnlessMoment, AUTO_LISTEN_DELAY_MS)
  }

  // --- listen first (spec §7.3) -------------------------------------------------
  /** Reads the current sentence aloud with the microphone paused, so it can't hear itself. */
  const readAloud = async (auto: boolean) => {
    if (!segment || speaking || ownWords !== null) return
    const afterMoment = micWasOn.current
    micWasOn.current = false
    const resumeLive = live && (afterMoment || liveSession.phase !== 'idle')
    const resumeTap = !live && (afterMoment || capture.phase === 'listening' || (auto && app.handsFree && praiseKey > 0))
    liveSession.stop()
    capture.cancel()
    setSpeaking(true)
    await speak(segment.content, SPEECH_LANG[lang])
    setSpeaking(false)
    // Something celebrated while this was read: the celebration gives the microphone back when it is over.
    if (celebrationRef.current) return
    if (resumeLive) void liveSession.start()
    else if (resumeTap) void capture.start()
  }
  const readAloudRef = useRef(readAloud)
  useLayoutEffect(() => {
    readAloudRef.current = readAloud
  })
  useEffect(() => {
    if (!app.listenFirst || finished || celebration || ownWords !== null || spokenIndex.current === index) return
    spokenIndex.current = index
    void readAloudRef.current(true)
  }, [app.listenFirst, finished, index, celebration, ownWords])
  useEffect(() => () => stopSpeaking(), [])

  // --- own words (DECISIONS #181) -------------------------------------------------
  const silence = useRef(() => {})
  const openMic = useRef(() => {})
  useLayoutEffect(() => {
    silence.current = () => {
      if (live ? liveSession.phase !== 'idle' : capture.phase !== 'idle') micWasOn.current = true
      stopAll()
    }
    openMic.current = () => {
      // The next sentence is read aloud first: that gives the microphone back when it is done.
      if (app.listenFirst || !micWasOn.current) return
      micWasOn.current = false
      if (document.visibilityState === 'hidden') return
      if (live) void liveSession.start()
      else void capture.start()
    }
  })
  // A moment begins: whatever was listening stops, before a word of it is heard.
  useEffect(() => {
    if (ownWords !== null) silence.current()
  }, [ownWords, index])
  useEffect(() => {
    if (!micReturns.current || ownWords !== null || celebration || finished) return
    micReturns.current = false
    openMic.current()
  }, [momentsDone, ownWords, celebration, finished])

  const finishMoment = async (spentMs: number) => {
    if (ownWords === null || finishingMoment.current || celebrationRef.current) return
    finishingMoment.current = true
    unlockAudio()
    micReturns.current = false
    try {
      const ended = await record(index, OWN_WORDS_SAID, spentMs, engine?.id ?? 'webspeech', micWasOn.current)
      if (ended) await finishWhenCelebrated()
      else if (!celebrationRef.current) {
        micReturns.current = true
        setMomentsDone((n) => n + 1)
      }
    } catch (error) {
      if (!(error instanceof PracticeError && error.code === 'outOfOrder')) throw error
    } finally {
      finishingMoment.current = false
    }
  }

  // --- memory mode --------------------------------------------------------------
  const memoryLevel = run.mode === 'memory' ? run.memoryLevel : undefined
  const showHint = (on: boolean) => {
    setHint(on)
    if (on && !run.entries[index]?.hinted) void markHinted(run.id, index)
  }

  const toggleMic = () => {
    if (busy || finished || speaking || ownWords !== null || celebrationRef.current) return
    unlockAudio()
    const idle = live ? liveSession.phase === 'idle' : capture.phase === 'idle'
    if (idle && !app.speechPrivacyAcknowledged) return setAskPrivacy(true)
    if (live) {
      if (idle) void liveSession.start()
      else liveSession.stop()
      return
    }
    if (idle) setFeedback(null)
    capture.toggle()
  }

  // Never keep the microphone open in the background.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        liveSession.stop()
        capture.cancel()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [liveSession, capture])

  // Only a run with progress is worth a "pause this session?" question; an untouched one just closes.
  const hasProgress = run.entries.some((entry) => entry.status !== 'pending' || entry.attempts > 0)
  const blocker = useBlocker(
    ({ nextLocation }) => hasProgress && !allowLeave.current && !finished && !nextLocation.pathname.endsWith('/summary'),
  )
  const leaveDialogOpen = leaving || blocker.state === 'blocked'
  // The time waits while something covers the prayer; at its end the prayer goes on by itself.
  const timer = useOwnWordsTimer({
    moment: ownWords !== null ? index : null,
    held: celebration !== null || leaveDialogOpen,
    limits,
    onOver: (spentMs) => void finishMoment(spentMs),
  })
  const endMoment = () => {
    if (timer.canFinish) void finishMoment(timer.spent())
  }
  useSpaceKey(ownWords === null ? toggleMic : endMoment)
  const stay = () => {
    setLeaving(false)
    if (blocker.state === 'blocked') blocker.reset()
  }

  const leave = async () => {
    stopAll()
    await pauseRun(run.id)
    allowLeave.current = true
    setLeaving(false)
    if (blocker.state === 'blocked') blocker.proceed()
    else navigate('/', { replace: true })
  }

  const skip = async () => {
    if (live) liveSession.discard()
    else capture.cancel()
    try {
      const next = await skipEntry(run.id, index)
      setFeedback(null)
      if (next.cursor >= total) {
        stopAll()
        await finish()
      }
    } catch (error) {
      // An accepted verdict for this sentence landed first: nothing left to skip.
      if (!(error instanceof PracticeError && error.code === 'outOfOrder')) throw error
    }
  }

  const switchMode = async () => {
    stopAll()
    micWasOn.current = false
    setFeedback(null)
    await updateAppSettings({ handsFree: !app.handsFree })
  }

  const previousEntry = index > 0 ? run.plan[index - 1] : undefined
  const previous = previousEntry ? segments.get(previousEntry.segmentId)?.content : undefined
  const next = index + 1 < total ? segments.get(run.plan[index + 1]!.segmentId)?.content : undefined
  const repetition = repetitionLabel(run.plan, index, (id) => texts.get(id)?.title ?? '')
  const done = run.entries.filter((e) => e.status !== 'pending').length
  const covered = live && listening ? liveSession.progress?.covered : undefined
  const memoryBadge = memoryLevel ? t('memory.badge', { level: t(`memory.levels.${memoryLevel}.name`) }) : null
  const visibleFeedback = feedback && feedback.entryIndex === index && !(listening && !live) ? feedback : null
  const encouragement = visibleFeedback ? guardianLine(visibleFeedback.result, failed, t) : null
  // After a failed try, say what the next one needs (only while the ladder still goes down).
  const nextTry = visibleFeedback && !visibleFeedback.result.accepted && needed < visibleFeedback.result.threshold ? Math.round(needed * 100) : null
  const golden = goldenMultiplier(data.readingMsToday) > 1
  // The verdict is drawn on the sentence itself; "nothing heard" has no words to colour.
  const stageDiff = visibleFeedback && visibleFeedback.result.reason !== 'empty' ? visibleFeedback.diff : undefined

  // A new sentence starts at the top of the scrolling middle (a long verse may have been scrolled).
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 })
  }, [index])

  // A verdict is read on the sentence: bring its first line up when the middle cannot show it all.
  useEffect(() => {
    const box = scroller.current
    const el = sentence.current
    if (!visibleFeedback || !box || !el || box.scrollHeight <= box.clientHeight) return
    box.scrollTo({ top: box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top - 8, behavior: scrollBehavior() })
  }, [visibleFeedback])

  // Reading a long verse aloud: keep the next words in the upper part of the middle, so nobody scrolls mid-sentence.
  const lastHeard = covered ? covered.lastIndexOf(true) : -1
  useEffect(() => {
    const box = scroller.current
    const words = sentence.current?.querySelectorAll(':scope > span')
    const word = words?.[lastHeard + 1] ?? words?.[lastHeard]
    if (lastHeard < 0 || !box || !word || box.scrollHeight <= box.clientHeight) return
    const top = box.getBoundingClientRect().top
    const bottom = word.getBoundingClientRect().bottom - top
    if (bottom > box.clientHeight * 0.66) box.scrollBy({ top: bottom - box.clientHeight * 0.4, behavior: scrollBehavior() })
  }, [lastHeard])

  const status = speaking
    ? t('player.listening')
    : checking
    ? t('speech.checking')
    : starting
    ? t('speech.starting')
    : listening
      ? live
        ? t('player.listeningLive')
        : t('speech.listening')
      : visibleFeedback
        ? t('player.retry')
        : live && praiseKey > 0
          ? t('player.pausedLive')
          : t('player.tapToSpeak')

  return (
    // A fixed-viewport screen (DECISIONS #124): header, the sentence scrolling in the middle, the controls always on screen.
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="z-20 shrink-0 border-b border-line bg-paper/90 px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <IconButton label={t('player.close')} icon="x" onClick={() => (hasProgress ? setLeaving(true) : void leave())} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-serif text-lg font-semibold">{run.title}</p>
            <ProgressBar className="mt-1" value={done} max={total} label={t('player.progress', { current: Math.min(done + 1, total), total })} />
          </div>
          <div className="text-right">
            <p className="tabular text-sm font-semibold text-ink">
              {Math.min(done + 1, total)}/{total}
            </p>
            <p className="tabular flex items-center justify-end gap-1 text-xs font-semibold text-gold-ink">
              {golden && (
                <span title={t('golden.badgeTitle')} className="rounded-full bg-gold-soft px-1.5 font-bold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--gold)_55%,transparent)]">
                  {t('golden.badge')}
                </span>
              )}
              {t('player.xp', { xp: run.xpEarned })}
            </p>
          </div>
        </div>
        {((engine?.id === 'webspeech' && ownWords === null) || memoryBadge) && (
          <div className="mx-auto mt-2 flex max-w-2xl items-center justify-between gap-2">
            <span className="text-xs font-semibold text-gold-ink">{memoryBadge}</span>
            {/* Not during own words: the switch would say it listens. */}
            {engine?.id === 'webspeech' && ownWords === null && (
            <button
              type="button"
              role="switch"
              aria-checked={app.handsFree}
              onClick={() => void switchMode()}
              title={app.handsFree ? t('player.liveOn') : t('player.liveOff')}
              className={cn(
                // 44 px tall, as every control on a phone (it was a 26 px pill).
                'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition-colors',
                app.handsFree ? 'border-ok/40 bg-ok-soft text-ok' : 'border-line bg-surface text-ink-soft',
              )}
            >
              <Icon name="radiance" size={16} />
              {t('player.liveMode')}
            </button>
            )}
          </div>
        )}
      </header>

      <main ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col items-center justify-center px-6 py-6">
          {!segment && !finished && (
            <div className="card flex max-w-xl flex-col items-center gap-3 p-5 text-center">
              <p className="text-ink-soft">{t('player.segmentMissing')}</p>
              <Button variant="secondary" onClick={() => void skip()}>
                {t('player.skip')}
              </Button>
            </div>
          )}
          {ownWords !== null && <OwnWordsStage key={index} prompt={ownWords} seconds={timer.seconds} maxSeconds={limits.maxSeconds} experimentId={run.experimentId} />}
          {segment && ownWords === null && (
            <SegmentStage
              previous={previous}
              previousDone={!!previousEntry && run.entries[index - 1]?.status === 'accepted'}
              current={segment.content}
              next={next}
              covered={covered}
              diff={stageDiff}
              ownWords={gentle && visibleFeedback?.result.reason !== 'extra'}
              sentenceRef={sentence}
              praiseKey={praiseKey}
              unlockLines={unlockLines}
              repetition={repetition}
              memoryLevel={memoryLevel}
              reveal={hint}
              gain={gain}
            />
          )}
        </div>
      </main>

      {/* The controls never leave the screen; what the last try needs is docked right above the microphone. */}
      <footer className="relative z-20 flex shrink-0 flex-col items-center gap-2 bg-paper/95 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),1rem)] backdrop-blur-md before:pointer-events-none before:absolute before:inset-x-0 before:-top-6 before:h-6 before:bg-gradient-to-t before:from-paper before:to-transparent">
        <div aria-live="polite" data-testid="player-feedback" className="flex w-full max-w-xl flex-col gap-2">
          <p key={praiseKey} className="sr-only">
            {praiseKey > 0 ? [t('player.great'), ...unlockLines].join('. ') : ''}
          </p>
          {visibleFeedback && (
            <div className="card card-framed flex items-start gap-2.5 px-3 py-2.5 text-left animate-rise">
              {/* The Guardian and his line only where the screen has height to spare; the message and the rung always. */}
              {encouragement && (
                <span className="-my-1 hidden shrink-0 tall:block">
                  <Guardian mood="encourage" size={44} decorative />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="leading-snug font-semibold text-bad">{visibleFeedback.message}</p>
                {encouragement && <p className="mt-0.5 line-clamp-2 hidden font-serif leading-snug text-ink-soft tall:block">{encouragement}</p>}
                {nextTry !== null && (
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-gold-ink">
                    <Icon name="sparkle" size={16} />
                    {t('player.nextTry', { percent: nextTry })}
                  </p>
                )}
              </div>
              <HowWeCount compact />
            </div>
          )}
          {offlineWarning && (
            <p role="status" className="rounded-xl bg-near-soft px-4 py-2.5 text-sm text-near">
              {t('speech.offline')}
            </p>
          )}
          {speechError && (
            <p role="alert" className="rounded-xl bg-bad-soft px-4 py-2.5 text-sm text-bad">
              {t(`speech.errors.${speechError}`)} {isIosStandalone() && t('speech.errors.iosStandalone')}
              {pointsToSpeechSettings(speechError) && <SpeechSettingsLink />}
            </p>
          )}
          {engineState.status === 'unsupported' && (
            <p role="alert" className="rounded-xl bg-bad-soft px-4 py-2.5 text-sm text-bad">
              {t(`speech.errors.${engineState.reason}`)}
              <SpeechSettingsLink />
            </p>
          )}
          {!live && listening && capture.transcript && (
            <p className="line-clamp-2 text-center font-serif text-ink-soft italic">{capture.transcript}</p>
          )}
        </div>
        {ownWords !== null && (
          <div className="flex w-full max-w-sm flex-col items-center gap-2 pb-2">
            <Button size="hero" block icon="check" disabled={!timer.canFinish} onClick={endMoment}>
              {t(closingMoment ? 'experiment.amen' : 'ownWords.finish')}
            </Button>
            <p role="status" className="min-h-5 text-center text-sm font-medium text-ink-soft">
              {timer.canFinish ? t('ownWords.ready') : <span aria-hidden>{t('ownWords.opensIn', { time: clockLabel(timer.untilFinish) })}</span>}
            </p>
          </div>
        )}
        <div className={cn('flex items-center gap-5', ownWords !== null && 'hidden')}>
          {ttsSupported() && segment ? (
            <IconButton outlined label={t('player.listen')} icon="speaker-high" onClick={() => void readAloud(false)} disabled={speaking || finished} />
          ) : (
            <span className="size-12" />
          )}
          <MicButton listening={listening} busy={busy || starting || checking} disabled={!engine || finished || speaking} onClick={toggleMic} />
          {memoryLevel ? (
            <button
              type="button"
              aria-label={t('memory.hint')}
              title={t('memory.hint')}
              onPointerDown={() => showHint(true)}
              onPointerUp={() => setHint(false)}
              onPointerLeave={() => setHint(false)}
              onPointerCancel={() => setHint(false)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return
                event.preventDefault()
                showHint(true)
                later(() => setHint(false), 2500)
              }}
              className={cn('inline-flex size-12 touch-none items-center justify-center rounded-full border border-line bg-surface text-ink-soft select-none', hint && 'border-gold text-gold-ink')}
            >
              <Icon name="eye-almond" size={20} />
            </button>
          ) : (
            <span className="size-12" />
          )}
        </div>
        {ownWords === null && <p className="h-5 text-sm font-medium text-ink-soft">{status}</p>}
        {ownWords === null && memoryLevel && <p className="max-w-sm text-center text-xs text-ink-faint">{t('memory.hintNote')}</p>}
        {failed >= SKIP_AFTER_FAILS && (live || !listening) && (
          <div className="flex flex-col items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => void skip()}>
              {t('player.skip')}
            </Button>
            <p className="text-xs text-ink-faint">{t('player.skipHint')}</p>
          </div>
        )}
      </footer>

      <SpeechPrivacyDialog
        open={askPrivacy}
        onDevice={engineState.status === 'ready' && engineState.onDevice}
        onClose={() => setAskPrivacy(false)}
        onAccept={async () => {
          setAskPrivacy(false)
          await updateAppSettings({ speechPrivacyAcknowledged: true })
          if (live) void liveSession.start()
          else void capture.start()
        }}
      />
      <Dialog
        open={leaveDialogOpen}
        onClose={stay}
        guide="rest"
        title={t('player.leaveTitle')}
        description={t('player.leaveBody')}
        actions={
          <>
            <Button variant="ghost" onClick={stay}>
              {t('player.stay')}
            </Button>
            <Button onClick={() => void leave()}>{t('player.leaveConfirm')}</Button>
          </>
        }
      />
      {celebration?.goalDays !== undefined && <GoalFanfare goalDays={celebration.goalDays} sounds={app.sounds} onClose={closeFanfare} />}
      {celebration && celebration.goalDays === undefined && celebration.queue.items.length > 0 && (
        <AchievementCelebration
          items={celebration.queue.items}
          more={celebration.queue.more}
          sounds={app.sounds}
          textTitle={(textId) => texts.get(textId)?.title}
          onDone={closeCelebration}
        />
      )}
    </div>
  )
}
