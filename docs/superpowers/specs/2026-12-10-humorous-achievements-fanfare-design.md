# Humorous achievements and the daily-goal fanfare — design

Owner request (2026-12-10): "a great, humorous achievement system designed around frequency, number of repetitions and
regularity", and "after the daily goal is reached, fanfares and music like Pixabay's *hallelujah*", alternating with
*gospel* and *heavenly transitions*. Decisions taken with the owner: rewrite every achievement and add new ones; warm,
biblical humour; the fanfare plays at once, with the microphone paused.

Constraints: no backend, no paid services, offline-first, PL + EN with identical i18n key sets.

## 1. Every achievement gets a name, a condition and a quip

Achievements stay data (`src/domain/gamification/rules.json`, DECISIONS #15); ids do not change, so every unlock a user
already has stays. Each achievement now has three texts, in `achievements.<ruleId>.*` in `pl.json` and `en.json`:

| Key     | What it is                                        | Example (`streak.40`)                                      |
|---------|---------------------------------------------------|------------------------------------------------------------|
| `name`  | funny, often a biblical pun, ≤ 32 characters      | *Czterdzieści dni na pustyni* / *Forty Days in the Desert*  |
| `desc`  | the plain condition, unchanged in tone            | *40 dni z rzędu* / *40 days in a row*                       |
| `quip`  | one warm line of humour, ≤ 90 characters (new)    | *Tyle że z Wi-Fi.* / *Same number, better snacks.*          |

- The condition stays plain so progress bars and "12 to go" remain readable; the joke lives in `name` and `quip`.
- `quip` shows once unlocked: in the achievement gallery row, on the session summary and on a text's page. A hidden
  achievement shows "???" for all three until unlocked (as today).
- **House rules for the copy**: laugh with the person and at the situation, never at prayer, God, Scripture or the
  saints; biblical figures and verses are welcome, preachers and teaching series never (DECISIONS #134). Polish and
  English are written separately — a pun is adapted, not translated. **No gendered verb forms** in Polish quips or
  names (*modliłeś/modliłaś*): present tense, impersonal or noun phrases only, because achievements are shared by every
  grammatical form. Per-text descriptions keep `{{title}}`.
- All ~70 existing achievements are renamed and get quips (e.g. `streak.7` *Siódmego dnia odpoczął. Ty nie.*,
  `daily.150` *Psałterz w jeden dzień* — 150 sentences, as many as the psalms, `comeback` *Syn marnotrawny*,
  `total.50000` *Gwiazdy na niebie* — Gen 15:5).

## 2. New achievements: frequency, repetitions, regularity

37 new rules. All but two metrics derive from rows Teleo already keeps (`dailyStats`, `textStats`); no Dexie version.

| Axis | Rule ids (tier) | Metric | Measured from |
|---|---|---|---|
| Regularity | `streak.40` (gold), `streak.1000` (diamond) | `bestStreak` (exists) | daily stats |
| Regularity | `goal.days.1` (bronze), `goal.days.7` (bronze), `goal.days.100` (platinum), `goal.days.365` (diamond) | `goalDays` (exists) | daily stats |
| Regularity | `goal.streak.3` (bronze), `.7` (silver), `.21` (gold), `.40` (platinum) | `goalStreakBest` | best run of days with the goal met; a frozen day bridges, as for the activity streak |
| Regularity | `weekly.5of7.x1` (bronze), `.x12` (platinum), `.x52` (diamond) | `weeklyRhythmBest` (exists) | daily stats |
| Regularity | `days.10` (bronze), `.40` (silver), `.100` (gold), `.365` (platinum), `.1000` (diamond) | `activeDays` | days with ≥ 1 accepted sentence, not necessarily in a row — the gentle twin of the streak |
| Regularity | `month.full.1` (gold), `month.full.12` (diamond) | `fullMonths` | calendar months in which every day was active (frozen days do not count) |
| Regularity | `sunday.4` (bronze), `sunday.52` (gold) | `activeSundays` | active days whose day key is a Sunday |
| Regularity | `hours.both.1` (bronze), `hours.both.30` (gold) | `morningAndEveningDays` | days with both the `morning` and the `evening` flag |
| Frequency | `day.sessions.3` (silver), `day.sessions.7` (gold) | `dailySessionsMax` | most sessions completed in one day (Dan 6:10; Ps 119:164) |
| Repetitions | `reps.total.10` (bronze), `.100` (silver), `.1000` (gold), `.10000` (platinum) | `totalRepetitions` | sum of `textStats.repetitions` |
| Repetitions (per text) | `text.reps.3` (bronze), `.12` (bronze), `.77` (silver), `.153` (gold) | `textRepetitions` (exists) | text stats |
| Repetitions (per text) | `text.day.10` (silver), `text.day.25` (gold, hidden) | `textBestDayRepetitions` | **new**: most repetitions of one text in one day |
| Surprise | `freeze.1` (bronze, hidden) | `frozenDays` | days bridged by a streak freeze |

- **New fields** on `TextStats`: `dayRepetitions?` (repetitions on `lastDayKey`) and `bestDayRepetitions?`, updated in
  `recordAttempt` when a full text is settled, before `lastDayKey` moves. Optional, so old rows and old backups stay
  valid (the backup validator accepts them as optional numbers); counting starts with this version.
- **Categories**: no new category. `goal.*`, `weekly.*`, `days.*`, `month.*` → `consistency`; `sunday.*`, `hours.*` →
  `time`; `day.sessions.*` → `sessions`; `reps.total.*` → `volume`; `freeze.1` → `other`; `text.*` → `text`. Rules are
  inserted next to their relatives, so the gallery keeps related achievements together.
- **A veteran's first session after the update** may unlock many achievements at once (with their XP). The player shows
  at most three unlock lines and "+N more"; the summary lists them all.

## 3. The daily-goal fanfare

When `recordAttempt` reports `goalReached` (once a day, spec §9.2) the session player:

1. **Pauses the microphone** the way *listen first* does (`liveSession.stop()`), remembering whether it was listening.
2. Opens **`GoalFanfare`**, a full-screen overlay: slowly turning gilt rays, *Cel dzienny osiągnięty! Alleluja!* /
   *Daily goal reached! Hallelujah!*, `+50 XP`, a rotating quip (`fanfare.quips.*`, ~10 per language), and the button
   *Amen, dalej* / *Amen, onwards*. Tapping anywhere also closes it.
3. **Plays** (when the *Sounds* setting is on and the page is visible): a harp glissando (*heavenly transition*) at
   0 s, a synthesized brass fanfare on top of it at ~0.9 s (Web Audio, like the chimes, notes in a pure module), and the
   day's music clip from ~2.4 s. Closing the overlay fades everything out in 0.3 s.
4. **Closes by itself** one second after the clip ends, and the microphone resumes if it was listening.

- **Rotation**: the clip is `TUNES[(goalDays − 1) mod 4]` and the transition alternates by the same count — every day a
  different one, no state stored. `goalDays` includes today.
- **Without sound** (setting off, audio unavailable, clip not cached): the overlay alone, plus the existing goal chime
  when sounds are on. `prefers-reduced-motion`: no turning rays.
- **Loading**: when the player opens and the goal is not yet met today, the day's clip and transition are fetched and
  decoded in the background (≤ 150 KB), so the fanfare starts at once. Playback uses the existing `AudioContext`
  (unlocked by the microphone tap).

### Sounds and their licences

Pixabay blocks automated downloads (Cloudflare challenge), so the sounds come from Wikimedia Commons, public domain
only — no attribution or share-alike duties, safe for a site hosted in the US:

| File (`public/sounds/`) | Source on Commons | Licence | Cut |
|---|---|---|---|
| `hallelujah-opening.mp3` | *Messiah Hallelujah Chorus 1916.ogg* (Edison Diamond Disc 4433) | PD — published 1916 | 6.8–17.5 s |
| `hallelujah-finale.mp3` | same | PD | 205.5–220.2 s (grand pause, last *Hal-le-lu-jah*) |
| `gospel-get-on-board.mp3` | *Gospel Train.mp3* (US Navy Band Sea Chanters, 2011) | PD — US government work | 50.8–59.6 s |
| `gospel-finale.mp3` | same | PD | 92.0–100.7 s |
| `harp-gliss-c.mp3` | *Gliss.ogg* | PD (author's release) | 0–3.2 s |
| `harp-gliss-ab.mp3` | *AsGliss.ogg* | PD (author's release) | 0–3.0 s |

Rejected: the 1953 Scherchen *Messiah* (protected in the US until 2063 under the Music Modernization Act), a
"closing bars" file whose performer and recording rights are unknown, CC BY-SA recordings (attribution and share-alike
duties). The owner can later drop other clips in (e.g. downloaded from Pixabay by hand — its licence allows use inside
an app): the build script takes its sources from one manifest.

- **`scripts/build-sounds.mjs`** (`npm run sounds`, dev only, needs ffmpeg): downloads the sources politely (descriptive
  User-Agent, pauses) into a git-ignored cache, cuts, removes hiss from the 1916 record (high-pass, low-pass, FFT
  denoise), fades, normalises loudness (−16 LUFS clips, −20 LUFS transitions, true peak −1.5 dB) and writes MP3s
  (64 kb/s mono for the 1916 record, 96 kb/s stereo for gospel, 80 kb/s for harps). ~465 KB in total, committed.
- **Offline**: `public/sounds/*.mp3` join the service worker's precache (`globPatterns`), so the fanfare plays without
  a network.

## 4. Code and tests

- `src/domain/gamification/metrics.ts` — new global metrics (`goalStreakBest`, `activeDays`, `fullMonths`,
  `activeSundays`, `morningAndEveningDays`, `dailySessionsMax`, `totalRepetitions`, `frozenDays`) and the text metric
  `textBestDayRepetitions`; `buildGlobalMetrics` takes `totalRepetitions`. Unit tests per metric: day start at 03:00,
  Sundays, leap February, a month with a frozen day, empty history.
- `rules.json` + `achievements.test.ts` — the 37 rules parse, sit in the right category, unlock at their thresholds.
- i18n — `name`, `desc`, `quip` for every rule, `fanfare.*`; the existing key-parity test keeps PL and EN aligned; a new
  test checks every rule has the three keys and no Polish quip or name contains a gendered past form
  (`-łeś`, `-łaś`, `-łem`, `-łam`).
- `src/domain/feedback/fanfare.ts` (pure) — `fanfareNotes()` (brass motif), `fanfarePlan(goalDays)` (clip + transition
  + timings); unit-tested. `src/lib/sound.ts` — `preloadFanfare`, `playFanfare`, `stopFanfare` (never throw).
- `src/screens/SessionPlayer/GoalFanfare.tsx` + wiring in the player (pause/resume of the microphone, celebration lines
  capped at three unlocks).
- `TextStats` fields + `recordAttempt` + backup validator (optional fields) — service tests with `fake-indexeddb`.
- e2e: reaching the daily goal in live mode shows the overlay, closes on *Amen*, and the microphone listens again.
- `docs/DECISIONS.md` #158 (achievements) and #159 (fanfare, sounds and licences); CHANGELOG.
