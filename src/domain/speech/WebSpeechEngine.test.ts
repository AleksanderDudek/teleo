import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLiveTracker, type LiveEvent } from '@/domain/live/liveTracker'
import { FakeRecognition } from '@/test/fakeRecognition'
import { SpeechError } from './SpeechEngine'
import { WebSpeechEngine } from './WebSpeechEngine'

const CHROME_UA = 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36'
const SAFARI_UA = 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15'
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36'
/** Chrome on Android with "Desktop site" on: nothing in the user agent says Android. */
const ANDROID_DESKTOP_SITE_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36'

/** Messenger's built-in browser on Android: a WebView (`; wv)`) that has the constructor and no speech service. */
const MESSENGER_ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 14; 2201116PG Build/UKQ1.230917.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/480.0.0.0;]'

const engine = (userAgent = CHROME_UA) =>
  new WebSpeechEngine({ scope: { SpeechRecognition: FakeRecognition }, userAgent })
const last = () => FakeRecognition.instances.at(-1)!

beforeEach(() => {
  FakeRecognition.reset()
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

/** Stand-in for `SpeechRecognitionPhrase`. */
class FakePhrase {
  readonly phrase: string
  readonly boost: number
  constructor(phrase: string, boost = 1) {
    this.phrase = phrase
    this.boost = boost
  }
}
const biasing = (userAgent = CHROME_UA) =>
  new WebSpeechEngine({ scope: { SpeechRecognition: FakeRecognition, SpeechRecognitionPhrase: FakePhrase }, userAgent })
const expected = [
  { phrase: 'Ojcze nasz', boost: 3 },
  { phrase: 'niebie', boost: 2 },
]

describe('WebSpeechEngine — contextual biasing (DECISIONS #147)', () => {
  it('tells on-device recognition which phrases to expect', async () => {
    FakeRecognition.availability = 'available'
    await biasing().start({ lang: 'pl-PL', phrases: () => expected })
    expect(last().phrases).toEqual([new FakePhrase('Ojcze nasz', 3), new FakePhrase('niebie', 2)])
  })

  it('leaves cloud recognition and browsers without phrases alone', async () => {
    await biasing().start({ lang: 'pl-PL', phrases: () => expected })
    expect(last().phrases).toEqual([])
    FakeRecognition.availability = 'available'
    await engine().start({ lang: 'pl-PL', phrases: () => expected })
    expect(last().phrases).toEqual([])
  })

  it('listens without them when the recogniser refuses them, and does not offer them again', async () => {
    FakeRecognition.availability = 'available'
    FakeRecognition.rejectPhrases = true
    const e = biasing()
    const onTranscript = vi.fn<(text: string) => void>()
    await e.start({ lang: 'pl-PL', phrases: () => expected, onTranscript })
    expect(FakeRecognition.instances).toHaveLength(2)
    expect(last()).toMatchObject({ phrases: [], running: true })
    last().emit([true, 'Ojcze nasz'])
    expect(onTranscript).toHaveBeenCalledWith('Ojcze nasz', true, [])
    await e.stop()
    await e.start({ lang: 'pl-PL', phrases: () => expected })
    expect(FakeRecognition.instances).toHaveLength(3)
    expect(last().phrases).toEqual([])
  })

  it('starts a tap again without them when the refusal comes after the start, rather than hearing nothing', async () => {
    FakeRecognition.availability = 'available'
    const onSilence = vi.fn<() => void>()
    const onTranscript = vi.fn<(text: string) => void>()
    await biasing().start({ lang: 'pl-PL', phrases: () => expected, onSilence, onTranscript })
    last().fail('phrases-not-supported')
    last().endUnexpectedly()
    expect(onSilence).not.toHaveBeenCalled()
    expect(FakeRecognition.instances).toHaveLength(1)
    expect(last()).toMatchObject({ startCalls: 2, phrases: [], running: true })
    last().emit([true, 'Ojcze nasz'])
    expect(onTranscript).toHaveBeenCalledWith('Ojcze nasz', true, [])
    // Only once: a recogniser that ends again on its own reports silence, as before.
    last().endUnexpectedly()
    expect(onSilence).toHaveBeenCalledTimes(1)
  })

  it('reads the phrases again when live recognition restarts', async () => {
    FakeRecognition.availability = 'available'
    let sentence = 'Ojcze nasz'
    await biasing().start({ lang: 'pl-PL', continuous: true, phrases: () => [{ phrase: sentence, boost: 3 }] })
    expect(last().phrases).toEqual([new FakePhrase('Ojcze nasz', 3)])
    sentence = 'Chleba naszego'
    last().emit([true, 'Ojcze nasz'])
    last().endUnexpectedly()
    await vi.advanceTimersByTimeAsync(0)
    expect(FakeRecognition.instances).toHaveLength(1)
    expect(last().phrases).toEqual([new FakePhrase('Chleba naszego', 3)])
  })
})

describe('WebSpeechEngine', () => {
  it('reports lack of support', async () => {
    const unsupported = new WebSpeechEngine({ scope: {} })
    expect(await unsupported.isSupported()).toBe(false)
    await expect(unsupported.start({ lang: 'pl-PL' })).rejects.toMatchObject({ code: 'not-supported' })
  })

  it('never touches the recogniser of an Android in-app browser: asking it about speech closes the whole app (DECISIONS #187)', async () => {
    const available = vi.spyOn(FakeRecognition, 'available')
    const inApp = engine(MESSENGER_ANDROID_UA)
    expect(await inApp.isSupported()).toBe(false)
    expect(await inApp.onDeviceStatus('pl-PL')).toBeUndefined()
    expect(await inApp.installOnDevice('pl-PL')).toBe(false)
    await expect(inApp.start({ lang: 'pl-PL' })).rejects.toMatchObject({ code: 'not-supported' })
    expect(available).not.toHaveBeenCalled()
    expect(FakeRecognition.instances).toHaveLength(0)
    // Chrome itself on the same phone is left as it was.
    expect(await engine(ANDROID_UA).isSupported()).toBe(true)
  })

  it('configures continuous recognition with interim results and 5 alternatives (DECISIONS #147)', async () => {
    await engine().start({ lang: 'pl-PL' })
    expect(last()).toMatchObject({ lang: 'pl-PL', continuous: true, interimResults: true, maxAlternatives: 5, processLocally: false })
  })

  it('prefers on-device recognition when the language pack is available', async () => {
    FakeRecognition.availability = 'available'
    await engine().start({ lang: 'en-US' })
    expect(last().processLocally).toBe(true)
  })

  it('streams the transcript and returns alternatives on stop', async () => {
    const transcripts: string[] = []
    const e = engine()
    await e.start({ lang: 'pl-PL', onTranscript: (text) => transcripts.push(text) })
    last().emit([true, 'Jestem spokojny'], [false, ' i pewny siebie', ' i pewny sobie'])
    expect(transcripts).toEqual(['Jestem spokojny i pewny siebie'])
    const result = await e.stop()
    expect(result.alternatives).toEqual(['Jestem spokojny i pewny siebie', 'Jestem spokojny i pewny sobie'])
    expect(result.engine).toBe('webspeech')
  })

  it('signals silence 1.5 s after the last result', async () => {
    const onSilence = vi.fn<() => void>()
    await engine().start({ lang: 'pl-PL', onSilence })
    last().emit([false, 'Jestem'])
    await vi.advanceTimersByTimeAsync(1400)
    last().emit([false, 'Jestem spokojny'])
    await vi.advanceTimersByTimeAsync(1400)
    expect(onSilence).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(200)
    expect(onSilence).toHaveBeenCalledTimes(1)
  })

  it('waits the quiet time asked for at start (a long sentence in tap mode)', async () => {
    const onSilence = vi.fn<() => void>()
    await engine().start({ lang: 'pl-PL', onSilence, silenceMs: 2700 })
    last().emit([false, 'Na początku stworzył Bóg'])
    await vi.advanceTimersByTimeAsync(2600)
    expect(onSilence).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(100)
    expect(onSilence).toHaveBeenCalledTimes(1)
  })

  it('caps one tap-mode utterance at 60 s even while words keep coming', async () => {
    const onSilence = vi.fn<() => void>()
    await engine().start({ lang: 'pl-PL', onSilence })
    for (let second = 1; second <= 59; second++) {
      last().emit([false, `słowo ${second}`])
      await vi.advanceTimersByTimeAsync(1000)
    }
    expect(onSilence).not.toHaveBeenCalled()
    last().emit([false, 'jeszcze'])
    await vi.advanceTimersByTimeAsync(1000)
    expect(onSilence).toHaveBeenCalledTimes(1)
  })

  it('gives up after 8 s of no speech in tap mode, but not in live mode', async () => {
    const tap = vi.fn<() => void>()
    const e = engine()
    await e.start({ lang: 'pl-PL', onSilence: tap })
    await vi.advanceTimersByTimeAsync(8000)
    expect(tap).toHaveBeenCalledTimes(1)
    e.abort()
    const live = vi.fn<() => void>()
    await engine().start({ lang: 'pl-PL', continuous: true, onSilence: live })
    await vi.advanceTimersByTimeAsync(20_000)
    expect(live).not.toHaveBeenCalled()
  })

  it('maps permission errors before start to a rejection', async () => {
    FakeRecognition.failOnStart = 'not-allowed'
    await expect(engine().start({ lang: 'pl-PL' })).rejects.toEqual(new SpeechError('permission-denied', 'not-allowed'))
  })

  it('reports network errors after start through onError', async () => {
    const onError = vi.fn<(error: SpeechError) => void>()
    await engine().start({ lang: 'pl-PL', onError })
    last().fail('network')
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: 'network' }))
  })

  it('restarts transparently in live mode when the browser ends recognition', async () => {
    const onRestart = vi.fn<() => void>()
    const transcripts: string[] = []
    await engine().start({ lang: 'pl-PL', continuous: true, onRestart, onTranscript: (t) => transcripts.push(t) })
    const recognition = last()
    recognition.emit([true, 'Ojcze nasz'])
    recognition.endUnexpectedly()
    expect(onRestart).toHaveBeenCalledTimes(1)
    expect(recognition.startCalls).toBe(2)
    recognition.emit([false, 'Chleba'])
    expect(transcripts.at(-1)).toBe('Chleba')
  })

  it('keeps restarting while speech is heard between stops (iOS ends after every phrase)', async () => {
    const onError = vi.fn<(error: SpeechError) => void>()
    const onRestart = vi.fn<() => void>()
    await engine().start({ lang: 'pl-PL', continuous: true, onError, onRestart })
    for (let i = 0; i < 12; i++) {
      last().emit([true, `zdanie ${i}`])
      await vi.advanceTimersByTimeAsync(2000)
      last().endUnexpectedly()
    }
    expect(onRestart).toHaveBeenCalledTimes(12)
    expect(onError).not.toHaveBeenCalled()
  })

  it('stops restarting after too many consecutive browser stops', async () => {
    const onError = vi.fn<(error: SpeechError) => void>()
    await engine().start({ lang: 'pl-PL', continuous: true, onError })
    for (let i = 0; i < 6; i++) last().endUnexpectedly()
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: 'network' }))
  })

  it('treats an unexpected end in tap mode as silence', async () => {
    const onSilence = vi.fn<() => void>()
    await engine().start({ lang: 'pl-PL', onSilence })
    last().endUnexpectedly()
    expect(onSilence).toHaveBeenCalledTimes(1)
  })

  it('refuses a second session while one is running', async () => {
    const e = engine()
    await e.start({ lang: 'pl-PL' })
    await expect(e.start({ lang: 'pl-PL' })).rejects.toMatchObject({ code: 'busy' })
  })

  it('collapses cumulative results on WebKit, keeps genuine repetitions on desktop Chrome', async () => {
    const safari = engine(SAFARI_UA)
    await safari.start({ lang: 'en-US' })
    last().emit([true, 'I am calm'], [true, 'I am calm and focused'])
    expect((await safari.stop()).alternatives[0]).toBe('I am calm and focused')

    const chrome = engine(CHROME_UA)
    await chrome.start({ lang: 'en-US' })
    last().emit([true, 'I am calm'], [true, 'I am calm'])
    expect((await chrome.stop()).alternatives[0]).toBe('I am calm I am calm')
  })

  it('does not repeat what was said on Android, where every growth step arrives as a new final result', async () => {
    const transcripts: string[] = []
    const e = engine(ANDROID_UA)
    await e.start({ lang: 'pl-PL', continuous: true, onTranscript: (text) => transcripts.push(text) })
    last().emit([true, 'Jestem'])
    last().emit([true, 'Jestem'], [true, 'Jestem spokojny'])
    last().emit([true, 'Jestem'], [true, 'Jestem spokojny'], [false, 'Jestem spokojny i pewny'])
    last().emit([true, 'Jestem'], [true, 'Jestem spokojny'], [true, 'Jestem spokojny i pewny siebie'], [true, 'Jestem spokojny i'])
    expect(transcripts).toEqual(['Jestem', 'Jestem spokojny', 'Jestem spokojny i pewny', 'Jestem spokojny i pewny siebie'])
  })

  it('lets live mode accept a sentence on Android and go on to the next one with no extra words', async () => {
    const tracker = createLiveTracker({ lang: 'pl' })
    const sentences = ['Jestem spokojny i pewny siebie.', 'Dziękuję za ten dzień.']
    const events: LiveEvent[] = []
    const take = (found: LiveEvent[]) => {
      events.push(...found)
      if (found.some((event) => event.type === 'accepted')) take(tracker.setTarget({ entryIndex: 1, source: sentences[1]! }))
    }
    const e = engine(ANDROID_UA)
    await e.start({ lang: 'pl-PL', continuous: true, onTranscript: (text, _final, others) => take(tracker.update(text, others)) })
    take(tracker.setTarget({ entryIndex: 0, source: sentences[0]! }))
    const first: Array<[boolean, string]> = [[true, 'Jestem'], [true, 'Jestem spokojny'], [true, 'Jestem spokojny i pewny siebie']]
    for (let i = 1; i <= first.length; i++) last().emit(...first.slice(0, i))
    last().emit(...first, [true, 'dziękuję'])
    last().emit(...first, [true, 'dziękuję'], [false, 'dziękuję za ten dzień'])
    expect(events.filter((event) => event.type !== 'progress')).toMatchObject([
      { type: 'accepted', entryIndex: 0 },
      { type: 'accepted', entryIndex: 1 },
    ])
  })

  it('hears a sentence said again on Android when the text repeats it, even after a misheard first word', async () => {
    const tracker = createLiveTracker({ lang: 'pl' })
    const sentence = 'Boże Ojcze, dziękuję Ci za to, że spełniłeś wszystkie moje marzenia.'
    const events: LiveEvent[] = []
    let next = 0
    const take = (found: LiveEvent[]) => {
      events.push(...found)
      if (found.some((event) => event.type === 'accepted') && ++next < 3) take(tracker.setTarget({ entryIndex: next, source: sentence }))
    }
    const e = engine(ANDROID_UA)
    await e.start({ lang: 'pl-PL', continuous: true, onTranscript: (text, _final, others) => take(tracker.update(text, others)) })
    take(tracker.setTarget({ entryIndex: 0, source: sentence }))
    // Android: one new final result per growth step of an utterance, all kept in the list.
    const words = 'Boże Ojcze dziękuję Ci za to że spełniłeś wszystkie moje marzenia'.split(' ')
    const growth = words.map((_, i): [boolean, string] => [true, words.slice(0, i + 1).join(' ')])
    const heard: Array<[boolean, string]> = []
    const say = (steps: Array<[boolean, string]>) => {
      for (const step of steps) {
        heard.push(step)
        last().emit(...heard)
      }
    }
    say(growth)
    // The second time the first word is misheard, then corrected in place.
    heard.push([false, 'Może'])
    last().emit(...heard)
    heard[heard.length - 1] = growth[0]!
    last().emit(...heard)
    say(growth.slice(1))
    say(growth)
    expect(events.filter((event) => event.type !== 'progress')).toMatchObject([
      { type: 'accepted', entryIndex: 0 },
      { type: 'accepted', entryIndex: 1 },
      { type: 'accepted', entryIndex: 2 },
    ])
  })

  it('learns that results are cumulative when the user agent does not say Android', async () => {
    const transcripts: string[] = []
    const e = engine(ANDROID_DESKTOP_SITE_UA)
    await e.start({ lang: 'en-US', continuous: true, onTranscript: (text) => transcripts.push(text) })
    last().emit([true, 'I'], [true, 'I am'], [true, 'I am calm'])
    last().emit([true, 'I'], [true, 'I am'], [true, 'I am calm'], [true, 'I am calm and'], [true, 'I am calm'])
    expect(transcripts).toEqual(['I am calm', 'I am calm and'])
  })

  it('abort during start leaves no microphone running and settles start()', async () => {
    let release: (status: 'available') => void = () => {}
    const scope = {
      SpeechRecognition: Object.assign(class extends FakeRecognition {}, {
        available: () => new Promise<'available'>((resolve) => (release = resolve)),
      }),
    }
    const e = new WebSpeechEngine({ scope, userAgent: CHROME_UA })
    const starting = e.start({ lang: 'pl-PL' })
    e.abort() // e.g. the page was hidden right after the tap
    release('available')
    await expect(starting).rejects.toMatchObject({ code: 'aborted' })
    expect(FakeRecognition.instances.filter((r) => r.running)).toHaveLength(0)
    await e.start({ lang: 'pl-PL' }) // not stuck in "busy"
  })

  it('abort before the browser confirms the start rejects start()', async () => {
    const e = engine()
    const starting = e.start({ lang: 'pl-PL' })
    await Promise.resolve()
    await Promise.resolve()
    e.abort()
    await expect(starting).rejects.toMatchObject({ code: 'aborted' })
  })

  it('returns an empty result when stopped while idle', async () => {
    expect((await engine().stop()).alternatives).toEqual([])
  })
})
