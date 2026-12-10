# Humorous Achievements and the Daily-Goal Fanfare — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give every achievement a funny name and a quip, add 37 achievements for frequency, repetitions and
regularity, and play a fanfare with public-domain hallelujah, gospel and harp sounds when the daily goal is reached.

**Architecture:** Achievements remain data (`rules.json`, measured by pure metrics in `src/domain/gamification`). Two
new optional `TextStats` fields record repetitions per day; every other new metric derives from `dailyStats`. The
fanfare is split three ways:
- a pure plan in `src/domain/feedback/fanfare.ts` (which clip, which transition, which line, timings);
- Web Audio playback in `src/lib/sound.ts`;
- an overlay component wired into the session player, which pauses and resumes the microphone.

Sounds are cut by a dev script from Wikimedia Commons, committed under `public/sounds/` and precached.

**Tech Stack:** TypeScript 6 strict, React 19, Dexie 4, Vitest 5 (node + jsdom projects), Playwright, Tailwind 4,
Web Audio API, ffmpeg (dev only).

**Spec:** [docs/superpowers/specs/2026-12-10-humorous-achievements-fanfare-design.md](../specs/2026-12-10-humorous-achievements-fanfare-design.md)
**Copy (all names, descriptions, quips, fanfare lines):** [2026-12-10-achievement-copy.json](2026-12-10-achievement-copy.json)

---

## Ground rules for the implementer

- Branch: `humorous-achievements` (already created, the spec is committed on it). Commit after every task with
  Conventional Commits and the trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Imports use `@/` for `src/`. No `enum`, no `namespace`. UI strings only through i18n keys present in **both**
  `src/i18n/pl.json` and `src/i18n/en.json`.
- Unit tests:

  | Command | Runs |
  |---|---|
  | `npm run test -- --run <path>` | one file |
  | `npm run test -- --run` | everything |

  Every `*.test.ts` runs in Node and every `*.test.tsx` runs in jsdom.
- `npm run typecheck` and `npm run lint` must be clean before each commit.
- Do **not** push. Merging into local `main` happens only in the last task.

## File map

| File | Change | Responsibility |
|---|---|---|
| `src/domain/gamification/streaks.ts` | modify | `nextDayRepetitions` (pure, per-text repetitions in one day) |
| `src/domain/gamification/metrics.ts` | modify | 8 new global metrics, 1 new text metric |
| `src/domain/gamification/rules.json` | modify | 37 new rules (102 in total) |
| `src/db/types.ts` | modify | `TextStats.dayRepetitions?`, `TextStats.bestDayRepetitions?` |
| `src/domain/backup/validate.ts` | modify | accept the two optional fields |
| `src/services/practice.ts` | modify | update the fields; `goalDays` on the outcome |
| `src/services/progress.ts` | modify | `totalRepetitions` input to the metrics |
| `src/i18n/pl.json`, `src/i18n/en.json` | modify | names, descriptions, quips, `fanfare.*`, `celebrate.more` |
| `src/i18n/dynamic.ts` | modify | `achievementQuip`, `fanfareQuip` |
| `src/components/AchievementRow.tsx`, `src/screens/SessionSummary/index.tsx` | modify | show the quip once unlocked |
| `src/screens/SessionPlayer/celebrate.ts` | modify | at most 3 unlock lines + "…and N more" |
| `src/domain/feedback/fanfare.ts` | create | pure fanfare plan, brass notes, timings |
| `scripts/build-sounds.mjs` | create | download + cut + normalise the six MP3s |
| `public/sounds/*.mp3` | create | the six committed clips |
| `vite.config.ts`, `package.json` | modify | precache `mp3`; `npm run sounds` |
| `src/lib/sound.ts` | modify | `preloadFanfare`, `playFanfare` → `FanfareHandle` |
| `src/screens/SessionPlayer/GoalFanfare.tsx` | create | the overlay |
| `src/screens/SessionPlayer/usePlayerData.ts`, `index.tsx` | modify | preload, open/close, microphone pause/resume, deferred finish |
| `e2e/fakeSpeech.ts`, `e2e/session.spec.ts` (+ any spec crossing the goal) | modify | fanfare e2e, renamed achievements |
| `docs/DECISIONS.md`, `CHANGELOG.md`, `CLAUDE.md` | modify | #158, #159, changelog, key-modules note |

---

### Task 1: Per-text repetitions in one day (pure)

**Files:**
- Modify: `src/domain/gamification/streaks.ts` (append after `nextTextDayStreak`)
- Test: `src/domain/gamification/streaks.test.ts`

- [ ] **Step 1: Write the failing test** — append to `src/domain/gamification/streaks.test.ts` (add
  `nextDayRepetitions` to the existing import from `./streaks`):

```ts
describe('nextDayRepetitions', () => {
  it('starts at 1 on a text never said', () => {
    expect(nextDayRepetitions({}, '2026-09-25')).toEqual({ dayRepetitions: 1, bestDayRepetitions: 1 })
  })

  it('counts on within the same day and raises the best', () => {
    const prev = { dayRepetitions: 4, bestDayRepetitions: 4, lastDayKey: '2026-09-25' }
    expect(nextDayRepetitions(prev, '2026-09-25')).toEqual({ dayRepetitions: 5, bestDayRepetitions: 5 })
  })

  it('starts again at 1 on another day and keeps the best', () => {
    const prev = { dayRepetitions: 9, bestDayRepetitions: 12, lastDayKey: '2026-09-24' }
    expect(nextDayRepetitions(prev, '2026-09-25')).toEqual({ dayRepetitions: 1, bestDayRepetitions: 12 })
  })

  it('counts a row written before the counter existed from 0', () => {
    expect(nextDayRepetitions({ lastDayKey: '2026-09-25' }, '2026-09-25')).toEqual({ dayRepetitions: 1, bestDayRepetitions: 1 })
  })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `npm run test -- --run src/domain/gamification/streaks.test.ts`
Expected: FAIL — `nextDayRepetitions` is not exported.

- [ ] **Step 3: Implement** — append to `src/domain/gamification/streaks.ts`:

```ts
export interface DayRepetitions {
  dayRepetitions: number
  bestDayRepetitions: number
}

/**
 * Per-text "said N times today" (`text.day.*`, DECISIONS #158), updated when a full text is settled on `today` —
 * before `lastDayKey` moves, so it still names the day of the previous repetition: the same day → +1, any other
 * day → 1. Rows written before the counter existed count from 0.
 */
export function nextDayRepetitions(
  prev: { dayRepetitions?: number; bestDayRepetitions?: number; lastDayKey?: DayKey },
  today: DayKey,
): DayRepetitions {
  const dayRepetitions = prev.lastDayKey === today ? (prev.dayRepetitions ?? 0) + 1 : 1
  return { dayRepetitions, bestDayRepetitions: Math.max(prev.bestDayRepetitions ?? 0, dayRepetitions) }
}
```

- [ ] **Step 4: Run it to see it pass**

Run: `npm run test -- --run src/domain/gamification/streaks.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/gamification/streaks.ts src/domain/gamification/streaks.test.ts
git commit -m "feat(achievements): count a text's repetitions within one day"
```

---

### Task 2: Achievement copy — names, descriptions, quips, fanfare lines

The copy is final and already validated: [2026-12-10-achievement-copy.json](2026-12-10-achievement-copy.json). The
file contains:
- `achievements.<ruleId>.{pl,en}.{name,quip[,desc]}` for all 102 rules. `desc` is given for the 37 new rules;
  existing descriptions stay.
- `fanfare.{pl,en}`.
- `celebrate.{pl,en}.more`.

Keys for rules that do not exist yet are harmless: the tests check rules → keys, not keys → rules.

**Files:**
- Modify: `src/i18n/pl.json`, `src/i18n/en.json` (generated by the script below)
- Modify: `src/i18n/dynamic.ts`
- Test: `src/i18n/dynamic.test.ts`
- Modify: `e2e/session.spec.ts` (two renamed achievements)

- [ ] **Step 1: Write the failing tests** — in `src/i18n/dynamic.test.ts`, replace the first test
  (`every achievement rule has a name and description in both languages`) with the block below, and add these
  imports at the top:

```ts
import type { TFunction } from 'i18next'
import { achievementQuip } from './dynamic'
```

```ts
  it('every achievement rule has a name, a description and a quip in both languages', () => {
    const missing = ACHIEVEMENT_RULES.flatMap((rule) =>
      [en, pl].flatMap((dict, i) =>
        ['name', 'desc', 'quip'].filter((field) => typeof lookup(dict, `achievements.${rule.id}.${field}`) !== 'string').map((f) => `${i ? 'pl' : 'en'}:${rule.id}.${f}`),
      ),
    )
    expect(missing).toEqual([])
  })

  it('keeps names to 32 characters and quips to 90 (one line on a phone)', () => {
    const tooLong = ACHIEVEMENT_RULES.flatMap((rule) =>
      [en, pl].flatMap((dict) => {
        const name = lookup(dict, `achievements.${rule.id}.name`) as string
        const quip = lookup(dict, `achievements.${rule.id}.quip`) as string
        return [...(name.length > 32 ? [name] : []), ...(quip.length > 90 ? [quip] : [])]
      }),
    )
    expect(tooLong).toEqual([])
  })

  it('uses no gendered past forms in Polish names and quips: everyone shares them (DECISIONS #158)', () => {
    const gendered = /(łeś|łaś|łem|łam)(?!\p{L})/u
    const offending = ACHIEVEMENT_RULES.flatMap((rule) =>
      ['name', 'quip'].map((field) => lookup(pl, `achievements.${rule.id}.${field}`) as string).filter((text) => gendered.test(text)),
    )
    expect(offending).toEqual([])
  })
```

And a new `describe` block at the end of the file:

```ts
describe('achievementQuip', () => {
  it("reads the rule's quip key", () => {
    const t = ((key: string) => key) as unknown as TFunction
    expect(achievementQuip(t, 'streak.40')).toBe('achievements.streak.40.quip')
  })
})
```

- [ ] **Step 2: Run them to see them fail**

Run: `npm run test -- --run src/i18n/dynamic.test.ts`
Expected: FAIL — no `quip` keys yet; `achievementQuip` not exported.

- [ ] **Step 3: Merge the copy into the dictionaries** — save this script as
  `"$TMPDIR/apply-achievement-copy.mjs"` and run it from the repository root:

```js
import fs from 'node:fs'

const copy = JSON.parse(fs.readFileSync('docs/superpowers/plans/2026-12-10-achievement-copy.json', 'utf8'))
for (const lang of ['pl', 'en']) {
  const file = `src/i18n/${lang}.json`
  const dict = JSON.parse(fs.readFileSync(file, 'utf8'))
  for (const [id, texts] of Object.entries(copy.achievements)) {
    let node = dict.achievements
    for (const part of id.split('.')) node = node[part] ??= {}
    const text = texts[lang]
    node.name = text.name
    if (text.desc) node.desc = text.desc
    node.quip = text.quip
    if (typeof node.desc !== 'string') throw new Error(`${lang}:${id} has no description`)
  }
  dict.fanfare = copy.fanfare[lang]
  dict.celebrate.more = copy.celebrate[lang].more
  fs.writeFileSync(file, JSON.stringify(dict, null, 2) + '\n')
}
console.log('copy applied')
```

Run: `node "$TMPDIR/apply-achievement-copy.mjs"`
Expected: `copy applied`; `git diff --stat src/i18n` shows both files changed.

- [ ] **Step 4: Add `achievementQuip`** — in `src/i18n/dynamic.ts`, after `achievementDescription`:

```ts
/** The line of humour shown once an achievement is unlocked (DECISIONS #158). */
export function achievementQuip(t: TFunction, ruleId: string): string {
  return tKey(t, `achievements.${ruleId}.quip`)
}
```

- [ ] **Step 5: Update the two e2e assertions that name renamed achievements** in `e2e/session.spec.ts`:

```ts
  test('a text said from memory at the hidden level earns “Wypisane na sercu”', async ({ page }) => {
```

```ts
    await expect(page.getByText('Wypisane na sercu', { exact: true })).toBeVisible()
```

```ts
    await expect(page.getByText('In the Beginning Was the Word')).toBeVisible()
```

(The first two replace the `Na pamięć` title and assertion, the third replaces `First Word`. `e2e/bible.spec.ts`
checks *Weź i czytaj* / *Take Up and Read*, which stay unchanged.)

- [ ] **Step 6: Run the tests**

Run: `npm run test -- --run src/i18n`
Expected: PASS (the key-parity test in `i18n.test.ts` included).

- [ ] **Step 7: Typecheck, lint, commit**

```bash
npm run typecheck && npm run lint
git add src/i18n e2e/session.spec.ts
git commit -m "feat(achievements): funny names and a quip for every achievement, in Polish and English"
```

---

### Task 3: Repetitions per day on `TextStats`, and `goalDays` on the outcome

**Files:**
- Modify: `src/db/types.ts:153-168` (`TextStats`)
- Modify: `src/domain/backup/validate.ts:363-375` (`textStats` checker)
- Modify: `src/services/practice.ts` (`ProgressOutcome`, full-text block, goal block)
- Test: `src/domain/backup/validate.test.ts`, `src/services/practice.test.ts`

- [ ] **Step 1: Write the failing tests**

In `src/services/practice.test.ts`, append:

```ts
describe('repetitions in one day and goal days (DECISIONS #158, #159)', () => {
  async function sayTimes(textKey: string, times: number, day: number) {
    const template = await createTemplate(`x${day}`, [{ textId: builtinTextId(textKey), repeat: times }])
    const run = await startRun({ kind: 'template', templateId: template.id }, at(day))
    let now = at(day)
    const outcomes = []
    for (let i = 0; i < run.plan.length; i++) {
      outcomes.push(await recordAttempt({ runId: run.id, entryIndex: i, evaluation: ok, engine: 'webspeech', durationMs: 900, now: (now += 1000) }))
    }
    return outcomes
  }

  it('counts a text said several times on one day, and keeps the best day', async () => {
    const id = builtinTextId('pl.chwala-ojcu')
    await sayTimes('pl.chwala-ojcu', 3, 25)
    expect(await db.textStats.get(id)).toMatchObject({ repetitions: 3, dayRepetitions: 3, bestDayRepetitions: 3, lastDayKey: '2026-09-25' })
    await sayTimes('pl.chwala-ojcu', 2, 26)
    expect(await db.textStats.get(id)).toMatchObject({ repetitions: 5, dayRepetitions: 2, bestDayRepetitions: 3, lastDayKey: '2026-09-26' })
  })

  it('tells the player how many days have met the goal, today included', async () => {
    // Glory Be has 2 sentences; 5 repetitions = 10 sentences = the daily goal set in beforeEach.
    const first = await sayTimes('pl.chwala-ojcu', 5, 25)
    expect(first.at(-1)).toMatchObject({ goalReached: true, goalDays: 1 })
    expect(first.slice(0, -1).every((o) => o.goalDays === undefined)).toBe(true)
    const second = await sayTimes('pl.chwala-ojcu', 5, 26)
    expect(second.at(-1)).toMatchObject({ goalReached: true, goalDays: 2 })
  })
})
```

In `src/domain/backup/validate.test.ts`, inside the `describe` that holds the `backupWith(emptyData())` checks
(around line 199), add:

```ts
  it('accepts the per-day repetition counters on text stats, and rejects them when not numbers (DECISIONS #158)', () => {
    const stats = { textId: 't1', repetitions: 3, segmentsAccepted: 6, currentDayStreak: 1, bestDayStreak: 1, perfectRuns: 0, consecutiveFirstTry: 0, bestConsecutiveFirstTry: 0, memoryRuns: 0, dayRepetitions: 3, bestDayRepetitions: 3 }
    expect(validateBackup(backupWith({ ...emptyData(), textStats: [stats] })).ok).toBe(true)
    expect(validateBackup(backupWith({ ...emptyData(), textStats: [{ ...stats, bestDayRepetitions: 'many' }] } as unknown as BackupData))).toMatchObject({
      ok: false,
      path: 'data.textStats[0].bestDayRepetitions',
    })
  })
```

(Before running, check how the neighbouring tests read a failure — e.g. line 211 uses `toMatchObject({ …path… })`.
Use the same field names as that test if they differ.)

- [ ] **Step 2: Run them to see them fail**

Run: `npm run test -- --run src/services/practice.test.ts src/domain/backup/validate.test.ts`
Expected: FAIL — `dayRepetitions` is missing; `goalDays` is undefined. The validator test fails on its
`bestDayRepetitions: 'many'` case: `objectFields` ignores unknown fields, so a bad value validates.

- [ ] **Step 3: Extend the row type** — in `src/db/types.ts`, inside `interface TextStats`, after `memoryRuns`:

```ts
  /** Full repetitions on `lastDayKey`; counted from the version that added it (DECISIONS #158). */
  dayRepetitions?: number
  /** Most full repetitions in one day (`text.day.*`). */
  bestDayRepetitions?: number
```

- [ ] **Step 4: Accept them in backups** — in `src/domain/backup/validate.ts`, in the `textStats` checker, after
  `['lastPracticedAt', optional(finiteNumber)],`:

```ts
  ['dayRepetitions', optional(finiteNumber)],
  ['bestDayRepetitions', optional(finiteNumber)],
```

- [ ] **Step 5: Update `recordAttempt`** — in `src/services/practice.ts`:

  1. Add `nextDayRepetitions` to the import from `@/domain/gamification` (the one that already imports
     `nextTextDayStreak`).
  2. In `interface ProgressOutcome`, after `goalReached: boolean`:

```ts
  /** Days with the daily goal met, today included — set only when `goalReached` (picks the fanfare, #159). */
  goalDays?: number
```

  3. In the full-text block, right **before** `const dayStreak = nextTextDayStreak(`:

```ts
      // Before `lastDayKey` moves: it still names the day of the previous repetition.
      const sameDay = nextDayRepetitions(textStats, dayKey)
      textStats.dayRepetitions = sameDay.dayRepetitions
      textStats.bestDayRepetitions = sameDay.bestDayRepetitions
```

  4. Right after the `await db.dailyStats.put(daily)` that follows `run.cursor = nextPending(…)`:

```ts
    if (result.goalReached) result.goalDays = await db.dailyStats.filter((d) => d.goalReached).count()
```

- [ ] **Step 6: Run the tests**

Run: `npm run test -- --run src/services/practice.test.ts src/domain/backup/validate.test.ts`
Expected: PASS.

- [ ] **Step 7: Typecheck, lint, commit**

```bash
npm run typecheck && npm run lint
git add src/db/types.ts src/domain/backup/validate.ts src/domain/backup/validate.test.ts src/services/practice.ts src/services/practice.test.ts
git commit -m "feat(achievements): keep a text's best day of repetitions; tell the player how many goal days there are"
```

---

### Task 4: New metrics and the 37 new rules

**Files:**
- Modify: `src/domain/gamification/metrics.ts`
- Modify: `src/domain/gamification/rules.json` (full replacement below)
- Modify: `src/services/progress.ts`
- Test: `src/domain/gamification/metrics.test.ts`, `src/domain/gamification/achievements.test.ts`,
  `src/services/practice.test.ts`

- [ ] **Step 1: Write the failing metric tests** — in `src/domain/gamification/metrics.test.ts`:

  1. In `it('lists the global metrics of the rule engine')`, append to **both** the array and the type union, after
     `'bibleWhole'`: `'goalStreakBest', 'activeDays', 'fullMonths', 'activeSundays', 'morningAndEveningDays',
     'dailySessionsMax', 'totalRepetitions', 'frozenDays'`.
  2. In `it('lists the per-text metrics')`, append `'textBestDayRepetitions'` to the array and
     `| 'textBestDayRepetitions'` to the type.
  3. In `it('aggregates daily stats and passes counters through')`, extend the expected object with (2026-09-20 is
     a Sunday):

```ts
      goalStreakBest: 2, // 20, 21 met the goal; 22 frozen bridges; 23 did not meet it
      activeDays: 3,
      fullMonths: 0,
      activeSundays: 1,
      morningAndEveningDays: 1,
      dailySessionsMax: 2,
      totalRepetitions: 0,
      frozenDays: 1,
```

  4. Append these tests inside `describe('buildGlobalMetrics', …)`:

```ts
  const build = (daily: DailyStatsLike[], today: DayKey = '2028-03-31', totalRepetitions?: number) =>
    buildGlobalMetrics({ daily, game: NO_COUNTERS, ownTexts: 0, level: 1, today, totalRepetitions })

  const monthOf = (year: number, month: number, days: number, overrides: Partial<DailyStatsLike> = {}) =>
    Array.from({ length: days }, (_, i) =>
      dayRow(`${year}-${String(month).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}` as DayKey, { segmentsAccepted: 1, ...overrides }),
    )

  it('is all zeros for an empty history (but the level, which starts at 1)', () => {
    const metrics = build([])
    expect(Object.entries(metrics).filter(([metric, value]) => metric !== 'level' && value !== 0)).toEqual([])
  })

  it('counts the best run of days with the goal met; a frozen day bridges it, a day short of the goal ends it', () => {
    const daily = [
      dayRow('2026-09-01', { segmentsAccepted: 10, goalReached: true }),
      dayRow('2026-09-02', { frozen: true }),
      dayRow('2026-09-03', { segmentsAccepted: 10, goalReached: true }),
      dayRow('2026-09-04', { segmentsAccepted: 10, goalReached: true }),
      dayRow('2026-09-05', { segmentsAccepted: 3 }),
      dayRow('2026-09-06', { segmentsAccepted: 10, goalReached: true }),
    ]
    expect(build(daily, '2026-09-06').goalStreakBest).toBe(3)
  })

  it('counts active days whether or not they follow each other', () => {
    const daily = [dayRow('2026-09-01', { segmentsAccepted: 1 }), dayRow('2026-09-09', { segmentsAccepted: 4 }), dayRow('2026-09-10'), dayRow('2026-09-11', { frozen: true })]
    expect(build(daily, '2026-09-11')).toMatchObject({ activeDays: 2, frozenDays: 1 })
  })

  it('counts a calendar month only when every one of its days was active — leap February too', () => {
    expect(build(monthOf(2028, 2, 29)).fullMonths).toBe(1)
    expect(build(monthOf(2028, 2, 28)).fullMonths).toBe(0)
    expect(build(monthOf(2026, 9, 30), '2026-09-30').fullMonths).toBe(1)
    expect(build([...monthOf(2026, 9, 30), ...monthOf(2026, 10, 31)], '2026-10-31').fullMonths).toBe(2)
  })

  it('does not count a month with a frozen day as full', () => {
    const september = monthOf(2026, 9, 30)
    september[14] = dayRow('2026-09-15', { frozen: true })
    expect(build(september, '2026-09-30').fullMonths).toBe(0)
  })

  it('counts Sundays by the day key, so a prayer after midnight belongs to the day before (day start 03:00)', () => {
    const sundayNight = dayKeyFor(new Date(2026, 8, 28, 1, 30).getTime(), 3) // Monday 01:30 → Sunday 27th
    expect(sundayNight).toBe('2026-09-27')
    const daily = [dayRow(sundayNight, { segmentsAccepted: 2 }), dayRow('2026-09-20', { segmentsAccepted: 1 }), dayRow('2026-09-13'), dayRow('2026-09-26', { segmentsAccepted: 5 })]
    expect(build(daily, '2026-09-28').activeSundays).toBe(2)
  })

  it('counts days with both a morning and an evening prayer, and the most sessions in one day', () => {
    const daily = [
      dayRow('2026-09-20', { segmentsAccepted: 4, morning: true, evening: true, sessionsCompleted: 3 }),
      dayRow('2026-09-21', { segmentsAccepted: 4, morning: true, sessionsCompleted: 7 }),
      dayRow('2026-09-22', { segmentsAccepted: 4, evening: true, sessionsCompleted: 1 }),
    ]
    expect(build(daily, '2026-09-22')).toMatchObject({ morningAndEveningDays: 1, dailySessionsMax: 7 })
  })

  it('passes the total of full repetitions through', () => {
    expect(build([], '2026-09-22', 120).totalRepetitions).toBe(120)
  })
```

  Add `import { dayKeyFor } from '@/domain/time/dayKey'` at the top.

  5. Append inside the `describe` for `buildTextMetrics` (create `describe('buildTextMetrics', …)` if it does not
     exist):

```ts
  it('reads the best day of repetitions, 0 on rows written before it was tracked', () => {
    expect(buildTextMetrics(textStats({ bestDayRepetitions: 11 }), 3).textBestDayRepetitions).toBe(11)
    expect(buildTextMetrics(textStats(), 3).textBestDayRepetitions).toBe(0)
  })
```

  Add `bestDayRepetitions?: number` support to the `textStats()` helper's type by keeping it
  `Partial<TextStatsLike>` (it already spreads overrides).

- [ ] **Step 2: Run them to see them fail**

Run: `npm run test -- --run src/domain/gamification/metrics.test.ts`
Expected: FAIL — new metrics are undefined.

- [ ] **Step 3: Implement the metrics** — in `src/domain/gamification/metrics.ts`:

  1. Imports:

```ts
import { isoWeekday } from '@/domain/time/dayKey'
```

  2. Append to `GLOBAL_METRICS` after `'bibleWhole',`:

```ts
  'goalStreakBest',
  'activeDays',
  'fullMonths',
  'activeSundays',
  'morningAndEveningDays',
  'dailySessionsMax',
  'totalRepetitions',
  'frozenDays',
```

  3. Append `'textBestDayRepetitions',` to `TEXT_METRICS`.
  4. In `interface TextStatsLike`, add `bestDayRepetitions?: number` with the doc comment
     `/** Most full repetitions in one day; missing on rows written before it was tracked. */`.
  5. Before `buildGlobalMetrics`, add:

```ts
const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()

/** Calendar months in which every day was active (a frozen day keeps a streak, not a full month). */
function fullMonths(daily: readonly DailyStatsLike[]): number {
  const activeByMonth = new Map<string, number>()
  for (const day of daily) {
    if (day.segmentsAccepted === 0) continue
    const month = day.dayKey.slice(0, 7)
    activeByMonth.set(month, (activeByMonth.get(month) ?? 0) + 1)
  }
  let full = 0
  for (const [month, active] of activeByMonth) {
    const [year, monthNumber] = month.split('-').map(Number)
    if (active === daysInMonth(year!, monthNumber!)) full++
  }
  return full
}
```

  6. `buildGlobalMetrics`: add `totalRepetitions?: number` to the input type with the comment
     `/** Sum of every text's full repetitions (`reps.total.*`). */`, destructure it, and add to the returned object
     after `bibleWhole`:

```ts
    // The goal streak: days with the goal met, bridged by frozen days like the activity streak.
    goalStreakBest: computeStreak(new Map(daily.map((day) => [day.dayKey, { active: day.goalReached, frozen: day.frozen }])), today).best,
    activeDays: count((day) => day.segmentsAccepted > 0),
    fullMonths: fullMonths(daily),
    activeSundays: count((day) => day.segmentsAccepted > 0 && isoWeekday(day.dayKey) === 7),
    morningAndEveningDays: count((day) => day.morning && day.evening),
    dailySessionsMax: daily.reduce((max, day) => Math.max(max, day.sessionsCompleted), 0),
    totalRepetitions: totalRepetitions ?? 0,
    frozenDays: count((day) => day.frozen),
```

  7. `buildTextMetrics`: add `textBestDayRepetitions: stats.bestDayRepetitions ?? 0,`.

- [ ] **Step 4: Run the metric tests**

Run: `npm run test -- --run src/domain/gamification/metrics.test.ts`
Expected: PASS.

- [ ] **Step 5: Write the failing rule tests** — in `src/domain/gamification/achievements.test.ts`:

  1. After `ADDED_GLOBAL_RULES`, add:

```ts
/** Owner request 2026-12-10: frequency, repetitions and regularity (DECISIONS #158). */
const FREQUENCY_TEXT_RULES: SpecRow<TextMetric>[] = [
  ['text.reps.3', 'textRepetitions', 3, 'bronze', 'text'],
  ['text.reps.12', 'textRepetitions', 12, 'bronze', 'text'],
  ['text.reps.77', 'textRepetitions', 77, 'silver', 'text'],
  ['text.reps.153', 'textRepetitions', 153, 'gold', 'text'],
  ['text.day.10', 'textBestDayRepetitions', 10, 'silver', 'text'],
  ['text.day.25', 'textBestDayRepetitions', 25, 'gold', 'text'],
]

const FREQUENCY_GLOBAL_RULES: SpecRow<GlobalMetric>[] = [
  ['streak.40', 'bestStreak', 40, 'gold', 'streak'],
  ['streak.1000', 'bestStreak', 1000, 'diamond', 'streak'],
  ['weekly.5of7.x1', 'weeklyRhythmBest', 1, 'bronze', 'consistency'],
  ['weekly.5of7.x12', 'weeklyRhythmBest', 12, 'platinum', 'consistency'],
  ['weekly.5of7.x52', 'weeklyRhythmBest', 52, 'diamond', 'consistency'],
  ['goal.days.1', 'goalDays', 1, 'bronze', 'consistency'],
  ['goal.days.7', 'goalDays', 7, 'bronze', 'consistency'],
  ['goal.days.100', 'goalDays', 100, 'platinum', 'consistency'],
  ['goal.days.365', 'goalDays', 365, 'diamond', 'consistency'],
  ['goal.streak.3', 'goalStreakBest', 3, 'bronze', 'consistency'],
  ['goal.streak.7', 'goalStreakBest', 7, 'silver', 'consistency'],
  ['goal.streak.21', 'goalStreakBest', 21, 'gold', 'consistency'],
  ['goal.streak.40', 'goalStreakBest', 40, 'platinum', 'consistency'],
  ['days.10', 'activeDays', 10, 'bronze', 'consistency'],
  ['days.40', 'activeDays', 40, 'silver', 'consistency'],
  ['days.100', 'activeDays', 100, 'gold', 'consistency'],
  ['days.365', 'activeDays', 365, 'platinum', 'consistency'],
  ['days.1000', 'activeDays', 1000, 'diamond', 'consistency'],
  ['month.full.1', 'fullMonths', 1, 'gold', 'consistency'],
  ['month.full.12', 'fullMonths', 12, 'diamond', 'consistency'],
  ['reps.total.10', 'totalRepetitions', 10, 'bronze', 'volume'],
  ['reps.total.100', 'totalRepetitions', 100, 'silver', 'volume'],
  ['reps.total.1000', 'totalRepetitions', 1000, 'gold', 'volume'],
  ['reps.total.10000', 'totalRepetitions', 10000, 'platinum', 'volume'],
  ['day.sessions.3', 'dailySessionsMax', 3, 'silver', 'sessions'],
  ['day.sessions.7', 'dailySessionsMax', 7, 'gold', 'sessions'],
  ['sunday.4', 'activeSundays', 4, 'bronze', 'time'],
  ['sunday.52', 'activeSundays', 52, 'gold', 'time'],
  ['hours.both.1', 'morningAndEveningDays', 1, 'bronze', 'time'],
  ['hours.both.30', 'morningAndEveningDays', 30, 'gold', 'time'],
  ['freeze.1', 'frozenDays', 1, 'bronze', 'other'],
]
```

  2. `const SPEC_HIDDEN = ['comeback', 'freeze.1', 'text.day.25', 'time.evening.7', 'time.morning.7']`
  3. In `it('defines every rule of spec §9.5–9.6 exactly once')`, add
     `...FREQUENCY_TEXT_RULES.map(specRule('text')),` and `...FREQUENCY_GLOBAL_RULES.map(specRule('global')),` to
     `expected`, and change `toHaveLength(65)` to `toHaveLength(102)`.
  4. In the `textMetrics()` helper, add `textBestDayRepetitions: 0,` to the defaults.
  5. Add one test inside `describe('ACHIEVEMENT_RULES', …)`:

```ts
  it('lists each family of achievements in rising thresholds, as the gallery shows them', () => {
    const families = new Map<string, number[]>()
    for (const r of ACHIEVEMENT_RULES) {
      const family = `${r.scope}:${r.metric}`
      families.set(family, [...(families.get(family) ?? []), r.threshold])
    }
    for (const [family, thresholds] of families) expect([family, thresholds]).toEqual([family, [...thresholds].sort((a, b) => a - b)])
  })
```

- [ ] **Step 6: Run them to see them fail**

Run: `npm run test -- --run src/domain/gamification/achievements.test.ts`
Expected: FAIL — 65 rules instead of 102.

- [ ] **Step 7: Replace `src/domain/gamification/rules.json`** with exactly:

```json
[
  { "id": "text.reps.1", "scope": "text", "metric": "textRepetitions", "threshold": 1, "tier": "bronze", "category": "text" },
  { "id": "text.reps.3", "scope": "text", "metric": "textRepetitions", "threshold": 3, "tier": "bronze", "category": "text" },
  { "id": "text.reps.7", "scope": "text", "metric": "textRepetitions", "threshold": 7, "tier": "bronze", "category": "text" },
  { "id": "text.reps.12", "scope": "text", "metric": "textRepetitions", "threshold": 12, "tier": "bronze", "category": "text" },
  { "id": "text.reps.21", "scope": "text", "metric": "textRepetitions", "threshold": 21, "tier": "silver", "category": "text" },
  { "id": "text.reps.50", "scope": "text", "metric": "textRepetitions", "threshold": 50, "tier": "silver", "category": "text" },
  { "id": "text.reps.77", "scope": "text", "metric": "textRepetitions", "threshold": 77, "tier": "silver", "category": "text" },
  { "id": "text.reps.100", "scope": "text", "metric": "textRepetitions", "threshold": 100, "tier": "gold", "category": "text" },
  { "id": "text.reps.153", "scope": "text", "metric": "textRepetitions", "threshold": 153, "tier": "gold", "category": "text" },
  { "id": "text.reps.365", "scope": "text", "metric": "textRepetitions", "threshold": 365, "tier": "platinum", "category": "text" },
  { "id": "text.reps.1000", "scope": "text", "metric": "textRepetitions", "threshold": 1000, "tier": "diamond", "category": "text" },
  { "id": "text.streak.3", "scope": "text", "metric": "textBestDayStreak", "threshold": 3, "tier": "bronze", "category": "text" },
  { "id": "text.streak.7", "scope": "text", "metric": "textBestDayStreak", "threshold": 7, "tier": "silver", "category": "text" },
  { "id": "text.streak.30", "scope": "text", "metric": "textBestDayStreak", "threshold": 30, "tier": "gold", "category": "text" },
  { "id": "text.streak.100", "scope": "text", "metric": "textBestDayStreak", "threshold": 100, "tier": "platinum", "category": "text" },
  { "id": "text.day.10", "scope": "text", "metric": "textBestDayRepetitions", "threshold": 10, "tier": "silver", "category": "text" },
  { "id": "text.day.25", "scope": "text", "metric": "textBestDayRepetitions", "threshold": 25, "tier": "gold", "category": "text", "hidden": true },
  { "id": "text.perfect", "scope": "text", "metric": "textFlawless", "threshold": 1, "tier": "silver", "category": "text" },
  { "id": "text.memory", "scope": "text", "metric": "textMemoryRuns", "threshold": 1, "tier": "gold", "category": "text" },

  { "id": "streak.2", "scope": "global", "metric": "bestStreak", "threshold": 2, "tier": "bronze", "category": "streak" },
  { "id": "streak.5", "scope": "global", "metric": "bestStreak", "threshold": 5, "tier": "bronze", "category": "streak" },
  { "id": "streak.7", "scope": "global", "metric": "bestStreak", "threshold": 7, "tier": "silver", "category": "streak" },
  { "id": "streak.14", "scope": "global", "metric": "bestStreak", "threshold": 14, "tier": "silver", "category": "streak" },
  { "id": "streak.30", "scope": "global", "metric": "bestStreak", "threshold": 30, "tier": "gold", "category": "streak" },
  { "id": "streak.40", "scope": "global", "metric": "bestStreak", "threshold": 40, "tier": "gold", "category": "streak" },
  { "id": "streak.60", "scope": "global", "metric": "bestStreak", "threshold": 60, "tier": "gold", "category": "streak" },
  { "id": "streak.100", "scope": "global", "metric": "bestStreak", "threshold": 100, "tier": "platinum", "category": "streak" },
  { "id": "streak.365", "scope": "global", "metric": "bestStreak", "threshold": 365, "tier": "diamond", "category": "streak" },
  { "id": "streak.1000", "scope": "global", "metric": "bestStreak", "threshold": 1000, "tier": "diamond", "category": "streak" },

  { "id": "weekly.5of7.x1", "scope": "global", "metric": "weeklyRhythmBest", "threshold": 1, "tier": "bronze", "category": "consistency" },
  { "id": "weekly.5of7.x4", "scope": "global", "metric": "weeklyRhythmBest", "threshold": 4, "tier": "gold", "category": "consistency" },
  { "id": "weekly.5of7.x12", "scope": "global", "metric": "weeklyRhythmBest", "threshold": 12, "tier": "platinum", "category": "consistency" },
  { "id": "weekly.5of7.x52", "scope": "global", "metric": "weeklyRhythmBest", "threshold": 52, "tier": "diamond", "category": "consistency" },
  { "id": "goal.days.1", "scope": "global", "metric": "goalDays", "threshold": 1, "tier": "bronze", "category": "consistency" },
  { "id": "goal.days.7", "scope": "global", "metric": "goalDays", "threshold": 7, "tier": "bronze", "category": "consistency" },
  { "id": "goal.days.30", "scope": "global", "metric": "goalDays", "threshold": 30, "tier": "gold", "category": "consistency" },
  { "id": "goal.days.100", "scope": "global", "metric": "goalDays", "threshold": 100, "tier": "platinum", "category": "consistency" },
  { "id": "goal.days.365", "scope": "global", "metric": "goalDays", "threshold": 365, "tier": "diamond", "category": "consistency" },
  { "id": "goal.streak.3", "scope": "global", "metric": "goalStreakBest", "threshold": 3, "tier": "bronze", "category": "consistency" },
  { "id": "goal.streak.7", "scope": "global", "metric": "goalStreakBest", "threshold": 7, "tier": "silver", "category": "consistency" },
  { "id": "goal.streak.21", "scope": "global", "metric": "goalStreakBest", "threshold": 21, "tier": "gold", "category": "consistency" },
  { "id": "goal.streak.40", "scope": "global", "metric": "goalStreakBest", "threshold": 40, "tier": "platinum", "category": "consistency" },
  { "id": "days.10", "scope": "global", "metric": "activeDays", "threshold": 10, "tier": "bronze", "category": "consistency" },
  { "id": "days.40", "scope": "global", "metric": "activeDays", "threshold": 40, "tier": "silver", "category": "consistency" },
  { "id": "days.100", "scope": "global", "metric": "activeDays", "threshold": 100, "tier": "gold", "category": "consistency" },
  { "id": "days.365", "scope": "global", "metric": "activeDays", "threshold": 365, "tier": "platinum", "category": "consistency" },
  { "id": "days.1000", "scope": "global", "metric": "activeDays", "threshold": 1000, "tier": "diamond", "category": "consistency" },
  { "id": "month.full.1", "scope": "global", "metric": "fullMonths", "threshold": 1, "tier": "gold", "category": "consistency" },
  { "id": "month.full.12", "scope": "global", "metric": "fullMonths", "threshold": 12, "tier": "diamond", "category": "consistency" },

  { "id": "daily.10", "scope": "global", "metric": "dailyMax", "threshold": 10, "tier": "bronze", "category": "daily" },
  { "id": "daily.25", "scope": "global", "metric": "dailyMax", "threshold": 25, "tier": "bronze", "category": "daily" },
  { "id": "daily.50", "scope": "global", "metric": "dailyMax", "threshold": 50, "tier": "silver", "category": "daily" },
  { "id": "daily.100", "scope": "global", "metric": "dailyMax", "threshold": 100, "tier": "gold", "category": "daily" },
  { "id": "daily.150", "scope": "global", "metric": "dailyMax", "threshold": 150, "tier": "platinum", "category": "daily" },

  { "id": "total.100", "scope": "global", "metric": "totalSegments", "threshold": 100, "tier": "bronze", "category": "volume" },
  { "id": "total.500", "scope": "global", "metric": "totalSegments", "threshold": 500, "tier": "silver", "category": "volume" },
  { "id": "total.1000", "scope": "global", "metric": "totalSegments", "threshold": 1000, "tier": "gold", "category": "volume" },
  { "id": "total.5000", "scope": "global", "metric": "totalSegments", "threshold": 5000, "tier": "platinum", "category": "volume" },
  { "id": "total.10000", "scope": "global", "metric": "totalSegments", "threshold": 10000, "tier": "diamond", "category": "volume" },
  { "id": "total.50000", "scope": "global", "metric": "totalSegments", "threshold": 50000, "tier": "diamond", "category": "volume" },
  { "id": "reps.total.10", "scope": "global", "metric": "totalRepetitions", "threshold": 10, "tier": "bronze", "category": "volume" },
  { "id": "reps.total.100", "scope": "global", "metric": "totalRepetitions", "threshold": 100, "tier": "silver", "category": "volume" },
  { "id": "reps.total.1000", "scope": "global", "metric": "totalRepetitions", "threshold": 1000, "tier": "gold", "category": "volume" },
  { "id": "reps.total.10000", "scope": "global", "metric": "totalRepetitions", "threshold": 10000, "tier": "platinum", "category": "volume" },

  { "id": "session.first", "scope": "global", "metric": "sessionsCompleted", "threshold": 1, "tier": "bronze", "category": "sessions" },
  { "id": "session.10", "scope": "global", "metric": "sessionsCompleted", "threshold": 10, "tier": "bronze", "category": "sessions" },
  { "id": "session.50", "scope": "global", "metric": "sessionsCompleted", "threshold": 50, "tier": "silver", "category": "sessions" },
  { "id": "session.100", "scope": "global", "metric": "sessionsCompleted", "threshold": 100, "tier": "gold", "category": "sessions" },
  { "id": "session.perfect", "scope": "global", "metric": "perfectSessions", "threshold": 1, "tier": "silver", "category": "sessions" },
  { "id": "session.long", "scope": "global", "metric": "fullSessions", "threshold": 1, "tier": "gold", "category": "sessions" },
  { "id": "day.sessions.3", "scope": "global", "metric": "dailySessionsMax", "threshold": 3, "tier": "silver", "category": "sessions" },
  { "id": "day.sessions.7", "scope": "global", "metric": "dailySessionsMax", "threshold": 7, "tier": "gold", "category": "sessions" },

  { "id": "time.morning.7", "scope": "global", "metric": "morningDays", "threshold": 7, "tier": "silver", "category": "time", "hidden": true },
  { "id": "time.evening.7", "scope": "global", "metric": "eveningDays", "threshold": 7, "tier": "silver", "category": "time", "hidden": true },
  { "id": "sunday.4", "scope": "global", "metric": "activeSundays", "threshold": 4, "tier": "bronze", "category": "time" },
  { "id": "sunday.52", "scope": "global", "metric": "activeSundays", "threshold": 52, "tier": "gold", "category": "time" },
  { "id": "hours.both.1", "scope": "global", "metric": "morningAndEveningDays", "threshold": 1, "tier": "bronze", "category": "time" },
  { "id": "hours.both.30", "scope": "global", "metric": "morningAndEveningDays", "threshold": 30, "tier": "gold", "category": "time" },

  { "id": "create.1", "scope": "global", "metric": "ownTexts", "threshold": 1, "tier": "bronze", "category": "other" },
  { "id": "create.5", "scope": "global", "metric": "ownTexts", "threshold": 5, "tier": "silver", "category": "other" },
  { "id": "bilingual", "scope": "global", "metric": "bilingualDays", "threshold": 1, "tier": "silver", "category": "other" },
  { "id": "comeback", "scope": "global", "metric": "comebacks", "threshold": 1, "tier": "bronze", "category": "other", "hidden": true },
  { "id": "freeze.1", "scope": "global", "metric": "frozenDays", "threshold": 1, "tier": "bronze", "category": "other", "hidden": true },

  { "id": "level.5", "scope": "global", "metric": "level", "threshold": 5, "tier": "silver", "category": "level" },
  { "id": "level.10", "scope": "global", "metric": "level", "threshold": 10, "tier": "gold", "category": "level" },
  { "id": "level.20", "scope": "global", "metric": "level", "threshold": 20, "tier": "diamond", "category": "level" },

  { "id": "golden.days.1", "scope": "global", "metric": "goldenDays", "threshold": 1, "tier": "bronze", "category": "golden" },
  { "id": "golden.days.7", "scope": "global", "metric": "goldenDays", "threshold": 7, "tier": "silver", "category": "golden" },
  { "id": "golden.days.30", "scope": "global", "metric": "goldenDays", "threshold": 30, "tier": "gold", "category": "golden" },
  { "id": "golden.days.100", "scope": "global", "metric": "goldenDays", "threshold": 100, "tier": "platinum", "category": "golden" },
  { "id": "golden.days.365", "scope": "global", "metric": "goldenDays", "threshold": 365, "tier": "diamond", "category": "golden" },

  { "id": "bible.readings.1", "scope": "global", "metric": "bibleReadings", "threshold": 1, "tier": "bronze", "category": "bible" },
  { "id": "bible.readings.7", "scope": "global", "metric": "bibleReadings", "threshold": 7, "tier": "bronze", "category": "bible" },
  { "id": "bible.readings.30", "scope": "global", "metric": "bibleReadings", "threshold": 30, "tier": "silver", "category": "bible" },
  { "id": "bible.readings.100", "scope": "global", "metric": "bibleReadings", "threshold": 100, "tier": "silver", "category": "bible" },
  { "id": "bible.readings.365", "scope": "global", "metric": "bibleReadings", "threshold": 365, "tier": "gold", "category": "bible" },
  { "id": "bible.readings.1000", "scope": "global", "metric": "bibleReadings", "threshold": 1000, "tier": "platinum", "category": "bible" },
  { "id": "bible.books.1", "scope": "global", "metric": "bibleBooks", "threshold": 1, "tier": "silver", "category": "bible" },
  { "id": "bible.books.10", "scope": "global", "metric": "bibleBooks", "threshold": 10, "tier": "gold", "category": "bible" },
  { "id": "bible.nt", "scope": "global", "metric": "bibleNewTestament", "threshold": 1, "tier": "platinum", "category": "bible" },
  { "id": "bible.ot", "scope": "global", "metric": "bibleOldTestament", "threshold": 1, "tier": "platinum", "category": "bible" },
  { "id": "bible.whole", "scope": "global", "metric": "bibleWhole", "threshold": 1, "tier": "diamond", "category": "bible" }
]
```

- [ ] **Step 8: Feed `totalRepetitions`** — in `src/services/progress.ts`, `unlockAchievements`, after
  `const bible = …`:

```ts
  // Full repetitions of every text, for `reps.total.*` (per-text stats do not change while this runs).
  const totalRepetitions = (await db.textStats.toArray()).reduce((sum, stats) => sum + stats.repetitions, 0)
```

  and pass it: `buildGlobalMetrics({ daily, game, ownTexts, level: levelInfo(game.totalXp).level, today: dayKey, bible, totalRepetitions })`.

- [ ] **Step 9: Write the integration test** — append to `src/services/practice.test.ts`:

```ts
describe('frequency achievements (DECISIONS #158)', () => {
  it('a prayer said ten times in a day earns its day, repetition and goal achievements', async () => {
    const id = builtinTextId('pl.chwala-ojcu')
    const template = await createTemplate('Dziesiątka', [{ textId: id, repeat: 10 }])
    const run = await startRun({ kind: 'template', templateId: template.id }, at(25))
    await speakAll(run, at(25))
    const keys = await unlockedKeys()
    const expected = [`text.reps.3:${id}`, `text.day.10:${id}`, 'reps.total.10', 'goal.days.1']
    expect(expected.filter((key) => !keys.has(key))).toEqual([])
    expect(keys.has(`text.reps.12:${id}`)).toBe(false) // ten, not twelve
    expect(keys.has('weekly.5of7.x1')).toBe(false) // one day is not a week
  })
})
```

- [ ] **Step 10: Run the suites**

Run: `npm run test -- --run src/domain/gamification src/services/practice.test.ts src/i18n`
Expected: PASS. `dynamic.test.ts` now checks all 102 rules' copy, which Task 2 already added.

- [ ] **Step 11: Run the whole unit suite** (other service tests may count unlocks):

Run: `npm run test -- --run`
Expected: PASS. If a test asserts an exact achievement count or list, update it only when the new count is what
the new rules imply. Note each such change in the commit message.

- [ ] **Step 12: Typecheck, lint, commit**

```bash
npm run typecheck && npm run lint
git add src/domain/gamification src/services/progress.ts src/services/practice.test.ts
git commit -m "feat(achievements): 37 new achievements for frequency, repetitions and regularity"
```

---

### Task 5: Show the quip; cap the unlock lines in the player

**Files:**
- Modify: `src/components/AchievementRow.tsx`
- Modify: `src/screens/SessionSummary/index.tsx:236-240`
- Modify: `src/screens/SessionPlayer/celebrate.ts`
- Test: `src/screens/SessionPlayer/celebrate.test.ts` (create)

- [ ] **Step 1: Write the failing test** — create `src/screens/SessionPlayer/celebrate.test.ts`:

```ts
import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'
import type { ProgressOutcome } from '@/services/practice'
import { celebrationLines, MAX_UNLOCK_LINES } from './celebrate'

/** Echoes the key and its options, so the test reads what would be translated. */
const t = ((key: string, options?: Record<string, unknown>) => (options ? `${key} ${JSON.stringify(options)}` : key)) as unknown as TFunction

const outcome = (ruleIds: string[]): ProgressOutcome => ({
  xpGained: 0,
  unlocked: ruleIds.map((ruleId) => ({ key: ruleId, ruleId, tier: 'bronze', xp: 10 })),
  streak: 1,
  goalReached: false,
  goalProgress: { done: 1, goal: 10 },
  freezeEarned: false,
})

describe('celebrationLines', () => {
  it('names every unlock when there are few', () => {
    expect(celebrationLines(outcome(['a', 'b']), t)).toEqual(['celebrate.unlocked: achievements.a.name', 'celebrate.unlocked: achievements.b.name'])
  })

  it('names three and counts the rest when a veteran unlocks many at once (DECISIONS #158)', () => {
    const lines = celebrationLines(outcome(['a', 'b', 'c', 'd', 'e']), t)
    expect(MAX_UNLOCK_LINES).toBe(3)
    expect(lines).toEqual([
      'celebrate.unlocked: achievements.a.name',
      'celebrate.unlocked: achievements.b.name',
      'celebrate.unlocked: achievements.c.name',
      'celebrate.more {"n":2}',
    ])
  })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `npm run test -- --run src/screens/SessionPlayer/celebrate.test.ts`
Expected: FAIL — `MAX_UNLOCK_LINES` not exported; five unlock lines returned.

- [ ] **Step 3: Implement** — in `src/screens/SessionPlayer/celebrate.ts`:

```ts
/** Unlock lines the player shows at most; the summary lists them all. */
export const MAX_UNLOCK_LINES = 3
```

and replace the `for (const unlock of outcome.unlocked) …` line with:

```ts
  for (const unlock of outcome.unlocked.slice(0, MAX_UNLOCK_LINES)) lines.push(`${t('celebrate.unlocked')}: ${achievementName(t, unlock.ruleId)}`)
  if (outcome.unlocked.length > MAX_UNLOCK_LINES) lines.push(t('celebrate.more', { n: outcome.unlocked.length - MAX_UNLOCK_LINES }))
```

(`n`, not `count`: `count` would make i18next look for plural keys.)

- [ ] **Step 4: Show the quip in the gallery row** — in `src/components/AchievementRow.tsx`, import
  `achievementQuip` from `@/i18n/dynamic`. Inside the `{row ? (…) : (…)}` branch, wrap the unlocked part in a
  fragment and put the quip before the date:

```tsx
        {row ? (
          <>
            <p className="mt-1 font-serif text-sm text-ink italic">{achievementQuip(t, rule.id)}</p>
            <p className="mt-1 text-xs text-ink-faint">
              {t('progress.unlockedOn', { date: new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(row.unlockedAt) })}
            </p>
          </>
        ) : (
```

- [ ] **Step 5: Show the quip on the summary** — in `src/screens/SessionSummary/index.tsx`, import `achievementQuip`
  next to `achievementDescription`. After the description `<p>` of each new achievement add:

```tsx
                  <p className="mt-0.5 font-serif text-sm text-ink italic">{achievementQuip(t, a.ruleId)}</p>
```

- [ ] **Step 6: Run the tests, typecheck, lint**

Run: `npm run test -- --run src/screens/SessionPlayer && npm run typecheck && npm run lint`
Expected: PASS / clean.

- [ ] **Step 7: Commit**

```bash
git add src/components/AchievementRow.tsx src/screens/SessionSummary/index.tsx src/screens/SessionPlayer/celebrate.ts src/screens/SessionPlayer/celebrate.test.ts
git commit -m "feat(achievements): show the quip once unlocked; at most three unlock lines in the player"
```

---

### Task 6: The fanfare plan (pure)

**Files:**
- Create: `src/domain/feedback/fanfare.ts`
- Test: `src/domain/feedback/fanfare.test.ts`
- Modify: `src/i18n/dynamic.ts` (`fanfareQuip`), `src/i18n/dynamic.test.ts`

- [ ] **Step 1: Write the failing tests** — create `src/domain/feedback/fanfare.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { FANFARE_QUIPS, FANFARE_TIMING, FANFARE_TRANSITIONS, FANFARE_TUNES, fanfareNotes, fanfarePlan } from './fanfare'

describe('fanfarePlan', () => {
  it('plays a different clip every day, hallelujah and gospel in turn (DECISIONS #159)', () => {
    expect([1, 2, 3, 4].map((day) => fanfarePlan(day).tune)).toEqual(['hallelujah-opening', 'gospel-get-on-board', 'hallelujah-finale', 'gospel-finale'])
    expect(fanfarePlan(5).tune).toBe('hallelujah-opening')
    for (let day = 1; day <= 8; day++) expect(fanfarePlan(day).tune.startsWith(day % 2 ? 'hallelujah' : 'gospel')).toBe(true)
  })

  it('alternates the harp transition by the same count', () => {
    expect([1, 2, 3, 4].map((day) => fanfarePlan(day).transition)).toEqual(['harp-gliss-c', 'harp-gliss-ab', 'harp-gliss-c', 'harp-gliss-ab'])
  })

  it('picks the line of the day from 1 to FANFARE_QUIPS, then starts over', () => {
    expect(fanfarePlan(1).quip).toBe(1)
    expect(fanfarePlan(FANFARE_QUIPS).quip).toBe(FANFARE_QUIPS)
    expect(fanfarePlan(FANFARE_QUIPS + 1).quip).toBe(1)
  })

  it('treats nonsense like the first day', () => {
    for (const odd of [0, -3, Number.NaN, 1.7]) expect(fanfarePlan(odd)).toEqual(fanfarePlan(1))
  })

  it('names only files the sounds script builds', () => {
    expect(FANFARE_TUNES).toHaveLength(4)
    expect(FANFARE_TRANSITIONS).toHaveLength(2)
  })
})

describe('fanfareNotes', () => {
  it('calls three short notes, then holds a major chord', () => {
    const notes = fanfareNotes()
    const [a, b, c, ...chord] = notes
    expect([a, b, c].every((n) => n!.duration < 0.3)).toBe(true)
    expect(chord).toHaveLength(3)
    expect(new Set(chord.map((n) => n.delay)).size).toBe(1)
    expect(chord.every((n) => n.duration >= 1)).toBe(true)
  })

  it('ends about when the music starts, so the brass hands over to it', () => {
    const end = Math.max(...fanfareNotes().map((n) => n.delay + n.duration))
    expect(FANFARE_TIMING.brassAt + end).toBeGreaterThanOrEqual(FANFARE_TIMING.tuneAt)
    expect(FANFARE_TIMING.brassAt + end).toBeLessThanOrEqual(FANFARE_TIMING.tuneAt + 0.3)
  })

  it('stays soft enough to sit under the music', () => {
    expect(fanfareNotes().every((n) => n.gain > 0 && n.gain <= 0.15)).toBe(true)
  })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `npm run test -- --run src/domain/feedback/fanfare.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement** — create `src/domain/feedback/fanfare.ts`:

```ts
import type { ChimeNote } from './chime'

/** The day's music, by file name in `public/sounds/` (built by `npm run sounds`, DECISIONS #159). */
export const FANFARE_TUNES = ['hallelujah-opening', 'gospel-get-on-board', 'hallelujah-finale', 'gospel-finale'] as const
/** The "heavenly transition" that opens the fanfare. */
export const FANFARE_TRANSITIONS = ['harp-gliss-c', 'harp-gliss-ab'] as const
export type FanfareTune = (typeof FANFARE_TUNES)[number]
export type FanfareTransition = (typeof FANFARE_TRANSITIONS)[number]

/** Lines under the title: i18n `fanfare.quips.1` … `fanfare.quips.10`. */
export const FANFARE_QUIPS = 10

/** Seconds. */
export const FANFARE_TIMING = {
  /** The synthesized brass call starts over the harp. */
  brassAt: 0.9,
  /** The day's music starts as the brass chord fades. */
  tuneAt: 2.4,
  /** Without music, the overlay stays this long. */
  silentSeconds: 4,
  /** The overlay closes this long after the music ends. */
  lingerSeconds: 1,
  /** Closing early fades the sound out over this time. */
  fadeSeconds: 0.3,
} as const

export interface FanfarePlan {
  tune: FanfareTune
  transition: FanfareTransition
  /** 1 … FANFARE_QUIPS */
  quip: number
}

/**
 * What today's fanfare plays. `goalDays` counts the days with the goal met, today included (1 = the first ever),
 * so every day brings the next clip — hallelujah and gospel in turn — with no state stored.
 */
export function fanfarePlan(goalDays: number): FanfarePlan {
  const day = Number.isFinite(goalDays) ? Math.max(0, Math.trunc(goalDays) - 1) : 0
  return {
    tune: FANFARE_TUNES[day % FANFARE_TUNES.length]!,
    transition: FANFARE_TRANSITIONS[day % FANFARE_TRANSITIONS.length]!,
    quip: (day % FANFARE_QUIPS) + 1,
  }
}

const note = (frequency: number, delay: number, duration: number, gain: number): ChimeNote => ({ frequency, delay, duration, gain })

/** The brass call over the harp: G–G–G, then a held C major chord (ta-ta-ta-taaa). Delays from `brassAt`. */
export function fanfareNotes(): ChimeNote[] {
  const G4 = 392
  const C5 = 523.25
  const E5 = 659.25
  const G5 = 783.99
  return [
    note(G4, 0, 0.16, 0.1),
    note(G4, 0.18, 0.16, 0.1),
    note(G4, 0.36, 0.16, 0.1),
    note(C5, 0.54, 1.1, 0.12),
    note(E5, 0.54, 1.1, 0.07),
    note(G5, 0.54, 1.1, 0.05),
  ]
}
```

- [ ] **Step 4: Run it to see it pass**

Run: `npm run test -- --run src/domain/feedback/fanfare.test.ts`
Expected: PASS. Check: brassAt 0.9 + chord end 1.64 = 2.54, which lies between tuneAt 2.4 and tuneAt + 0.3.

- [ ] **Step 5: Add `fanfareQuip`, test first** — in `src/i18n/dynamic.test.ts`, inside
  `describe('runtime translation keys', …)`:

```ts
  it('has every fanfare line in both languages', () => {
    for (const dict of [en, pl]) {
      for (let n = 1; n <= FANFARE_QUIPS; n++) expect(typeof lookup(dict, `fanfare.quips.${n}`)).toBe('string')
    }
  })
```

  Import `FANFARE_QUIPS` from `@/domain/feedback/fanfare`. The copy is already in the dictionaries from Task 2, so
  this test passes as soon as the import resolves. Then in `src/i18n/dynamic.ts`:

```ts
import { fanfarePlan } from '@/domain/feedback/fanfare'

/** The fanfare's line of the day (DECISIONS #159). */
export function fanfareQuip(t: TFunction, goalDays: number): string {
  return tKey(t, `fanfare.quips.${fanfarePlan(goalDays).quip}`)
}
```

- [ ] **Step 6: Run, typecheck, lint, commit**

```bash
npm run test -- --run src/domain/feedback src/i18n && npm run typecheck && npm run lint
git add src/domain/feedback/fanfare.ts src/domain/feedback/fanfare.test.ts src/i18n/dynamic.ts src/i18n/dynamic.test.ts
git commit -m "feat(fanfare): pick the day's music, transition and line; the brass call"
```

---

### Task 7: The sounds — build script, files, precache

**Files:**
- Create: `scripts/build-sounds.mjs`
- Create: `public/sounds/{hallelujah-opening,hallelujah-finale,gospel-get-on-board,gospel-finale,harp-gliss-c,harp-gliss-ab}.mp3`
- Modify: `package.json` (`scripts.sounds`), `vite.config.ts:148` (`globPatterns`)

- [ ] **Step 1: Write the script** — create `scripts/build-sounds.mjs`:

```js
// Cuts the daily-goal fanfare's sounds from public-domain recordings on Wikimedia Commons (DECISIONS #159).
// Dev only, needs ffmpeg with libmp3lame on PATH:  npm run sounds
// Sources are cached in node_modules/.cache/teleo-sounds (git-ignored); the MP3s in public/sounds are committed.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const CACHE = 'node_modules/.cache/teleo-sounds'
const OUT = 'public/sounds'
const USER_AGENT = 'TeleoSoundBuilder/1.0 (offline prayer app; one-off download of public-domain audio)'
/** Rumble and hiss of the 1916 acoustic recording. */
const OLD_RECORD = 'highpass=f=90,lowpass=f=6500,afftdn=nr=14:nf=-35'

/** Every source is public domain: nothing to attribute, safe for a site hosted in the US. */
const SOURCES = {
  hallelujah1916: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/9/90/Messiah_Hallelujah_Chorus_1916.ogg',
    file: 'hallelujah-1916.ogg',
    licence: 'public domain: published 1916 (Edison Diamond Disc 4433)',
  },
  gospelTrain: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/9/92/Gospel_Train.mp3',
    file: 'gospel-train.mp3',
    licence: 'public domain: US Navy Band Sea Chanters, a work of the US federal government',
  },
  glissC: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/7/7f/Gliss.ogg',
    file: 'harp-gliss-c.ogg',
    licence: 'public domain: released by its author',
  },
  glissAb: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/1/1e/AsGliss.ogg',
    file: 'harp-gliss-ab.ogg',
    licence: 'public domain: released by its author',
  },
}

/** Cut points were found with word timestamps and the loudness envelope; see DECISIONS #159. */
const CLIPS = [
  { name: 'hallelujah-opening', source: 'hallelujah1916', from: 6.8, to: 17.5, fadeOut: 1.5, lufs: -16, filters: OLD_RECORD, channels: 1, bitrate: '64k' },
  { name: 'hallelujah-finale', source: 'hallelujah1916', from: 205.5, to: 220.2, fadeOut: 1.2, lufs: -16, filters: OLD_RECORD, channels: 1, bitrate: '64k' },
  { name: 'gospel-get-on-board', source: 'gospelTrain', from: 50.8, to: 59.6, fadeOut: 1.4, lufs: -16, channels: 2, bitrate: '96k' },
  { name: 'gospel-finale', source: 'gospelTrain', from: 92.0, to: 100.7, fadeOut: 0.9, lufs: -16, channels: 2, bitrate: '96k' },
  { name: 'harp-gliss-c', source: 'glissC', from: 0, to: 3.2, fadeOut: 1.2, lufs: -20, channels: 2, bitrate: '80k' },
  { name: 'harp-gliss-ab', source: 'glissAb', from: 0, to: 3.0, fadeOut: 1.2, lufs: -20, channels: 2, bitrate: '80k' },
]

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Downloads once, politely: a descriptive User-Agent, a pause after each file, backing off on 429/5xx. */
async function download(source) {
  const path = join(CACHE, source.file)
  if (existsSync(path)) return path
  for (let attempt = 1; attempt <= 4; attempt++) {
    const response = await fetch(source.url, { headers: { 'User-Agent': USER_AGENT } })
    if (response.ok) {
      writeFileSync(path, Buffer.from(await response.arrayBuffer()))
      console.log(`downloaded ${source.file} (${source.licence})`)
      await sleep(2000)
      return path
    }
    if (response.status !== 429 && response.status < 500) throw new Error(`${source.url}: HTTP ${response.status}`)
    await sleep(5000 * attempt)
  }
  throw new Error(`${source.url}: still refused after 4 attempts`)
}

function cut(clip, input) {
  const length = clip.to - clip.from
  const chain = [
    clip.filters,
    'afade=t=in:d=0.04',
    `afade=t=out:st=${(length - clip.fadeOut).toFixed(2)}:d=${clip.fadeOut}`,
    `loudnorm=I=${clip.lufs}:TP=-1.5:LRA=11`,
  ]
    .filter(Boolean)
    .join(',')
  const output = join(OUT, `${clip.name}.mp3`)
  execFileSync(
    'ffmpeg',
    ['-v', 'error', '-y', '-ss', String(clip.from), '-to', String(clip.to), '-i', input, '-af', chain, '-ar', '44100', '-ac', String(clip.channels), '-c:a', 'libmp3lame', '-b:a', clip.bitrate, '-map_metadata', '-1', output],
    { stdio: 'inherit' },
  )
  console.log(`${clip.name.padEnd(22)} ${length.toFixed(1)} s  ${Math.round(statSync(output).size / 1024)} KB`)
}

mkdirSync(CACHE, { recursive: true })
mkdirSync(OUT, { recursive: true })
for (const clip of CLIPS) cut(clip, await download(SOURCES[clip.source]))
```

- [ ] **Step 2: Register it** — in `package.json` `scripts`, after `"og": …`:

```json
    "sounds": "node scripts/build-sounds.mjs"
```

- [ ] **Step 3: Build the sounds**

Run: `npm run sounds`
Expected: four `downloaded …` lines (on a cold cache), then six clip lines. Total size is about 465 KB, and every
file is under 120 KB:

```
hallelujah-opening     10.7 s  …
hallelujah-finale      14.7 s  …
gospel-get-on-board     8.8 s  …
gospel-finale           8.7 s  …
harp-gliss-c            3.2 s  …
harp-gliss-ab           3.0 s  …
```

If Commons answers 429 repeatedly, wait a minute and run it again — downloaded files are cached.

- [ ] **Step 4: Check loudness** (optional sanity check):

Run: `for f in public/sounds/*.mp3; do ffmpeg -hide_banner -i "$f" -af ebur128=peak=true -f null - 2>&1 | grep -E '^\s+I:' | tail -1 | sed "s|^|$f |"; done`
Expected: about −16 LUFS for the four music clips and about −20 LUFS for the harps, within ±1.5.

- [ ] **Step 5: Precache them** — in `vite.config.ts`, `injectManifest.globPatterns`:

```ts
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest,mp3}'],
```

- [ ] **Step 6: Verify the build precaches the six files**

Run: `npm run build && grep -o 'sounds/[a-z-]*\.mp3' dist/sw.js | sort -u`
Expected: the six file names.

- [ ] **Step 7: Commit**

```bash
git add scripts/build-sounds.mjs package.json vite.config.ts public/sounds
git commit -m "feat(fanfare): public-domain hallelujah, gospel and harp clips, cut by npm run sounds and precached"
```

---

### Task 8: Playback in `src/lib/sound.ts`

**Files:**
- Modify: `src/lib/sound.ts`
- Test: `src/lib/sound.test.ts` (create; Node project — no `AudioContext`, so it tests the safe fallbacks)

- [ ] **Step 1: Write the failing test** — create `src/lib/sound.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { fanfarePlan } from '@/domain/feedback/fanfare'
import { playFanfare, preloadFanfare } from './sound'

describe('fanfare playback without audio', () => {
  it('never throws and plays nothing when there is no AudioContext', async () => {
    expect(() => preloadFanfare(fanfarePlan(1))).not.toThrow()
    await expect(playFanfare(fanfarePlan(1))).resolves.toBeNull()
  })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `npm run test -- --run src/lib/sound.test.ts`
Expected: FAIL — `playFanfare` not exported.

- [ ] **Step 3: Implement** — in `src/lib/sound.ts`, add the import and append the code below:

```ts
import { FANFARE_TIMING, fanfareNotes, type FanfarePlan } from '@/domain/feedback/fanfare'
```

```ts
/** Decoded clips by URL; a failed load is forgotten, so the next fanfare tries again. */
const clips = new Map<string, Promise<AudioBuffer | null>>()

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
 * `null` — nothing plays — when audio is unavailable, the page is hidden or the music cannot be loaded. Never throws.
 */
export async function playFanfare(plan: FanfarePlan): Promise<FanfareHandle | null> {
  try {
    const ctx = audio()
    if (!ctx || document.visibilityState === 'hidden') return null
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {})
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
```

- [ ] **Step 4: Run, typecheck, lint**

Run: `npm run test -- --run src/lib/sound.test.ts && npm run typecheck && npm run lint`
Expected: PASS / clean.

- [ ] **Step 5: Commit**

```bash
git add src/lib/sound.ts src/lib/sound.test.ts
git commit -m "feat(fanfare): play the harp, the brass call and the day's music with Web Audio"
```

---

### Task 9: The `GoalFanfare` overlay

**Files:**
- Create: `src/screens/SessionPlayer/GoalFanfare.tsx`
- Test: `src/screens/SessionPlayer/GoalFanfare.test.tsx` (jsdom)

- [ ] **Step 1: Write the failing test** — create `src/screens/SessionPlayer/GoalFanfare.test.tsx`:

```tsx
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fanfarePlan } from '@/domain/feedback/fanfare'
import { initI18n } from '@/i18n'
import { playChime, playFanfare } from '@/lib/sound'
import { GoalFanfare } from './GoalFanfare'

vi.mock('@/lib/sound', () => ({ playFanfare: vi.fn(), playChime: vi.fn() }))

const stop = vi.fn<(fade?: number) => void>()
const flush = () => act(async () => {})

describe('GoalFanfare (DECISIONS #159)', () => {
  beforeAll(async () => {
    await initI18n('en')
  })
  beforeEach(() => {
    vi.useFakeTimers()
    vi.mocked(playFanfare).mockResolvedValue({ seconds: 3, stop })
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  it("shows the goal, the bonus and the day's line, and plays the day's music", async () => {
    render(<GoalFanfare goalDays={2} sounds onClose={() => {}} />)
    await flush()
    expect(screen.getByRole('heading', { name: 'Daily goal reached! Hallelujah!' })).toBeInTheDocument()
    expect(screen.getByText('+50 XP')).toBeInTheDocument()
    expect(screen.getByText('The angel choir just took a deep breath.')).toBeInTheDocument()
    expect(playFanfare).toHaveBeenCalledWith(fanfarePlan(2))
  })

  it('closes on Amen, once, and fades the music out', async () => {
    const onClose = vi.fn()
    render(<GoalFanfare goalDays={1} sounds onClose={onClose} />)
    await flush()
    fireEvent.click(screen.getByRole('button', { name: 'Amen, onwards' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(stop).toHaveBeenCalled()
  })

  it('closes on Escape', async () => {
    const onClose = vi.fn()
    render(<GoalFanfare goalDays={1} sounds onClose={onClose} />)
    await flush()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes by itself a second after the music ends', async () => {
    const onClose = vi.fn()
    render(<GoalFanfare goalDays={1} sounds onClose={onClose} />)
    await flush()
    act(() => vi.advanceTimersByTime(3999))
    expect(onClose).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('without sound plays nothing and closes after the quiet pause', async () => {
    const onClose = vi.fn()
    render(<GoalFanfare goalDays={1} sounds={false} onClose={onClose} />)
    await flush()
    expect(playFanfare).not.toHaveBeenCalled()
    expect(playChime).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(5000))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('rings the goal chime when the music cannot play', async () => {
    vi.mocked(playFanfare).mockResolvedValue(null)
    render(<GoalFanfare goalDays={1} sounds onClose={() => {}} />)
    await flush()
    expect(playChime).toHaveBeenCalledWith('goal')
  })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `npm run test -- --run src/screens/SessionPlayer/GoalFanfare.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement** — create `src/screens/SessionPlayer/GoalFanfare.tsx`:

```tsx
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
```

- [ ] **Step 4: Run it to see it pass**

Run: `npm run test -- --run src/screens/SessionPlayer/GoalFanfare.test.tsx`
Expected: PASS. If `initI18n` from `@/i18n` is not the module's export path, import it from `@/i18n/index`.

- [ ] **Step 5: Typecheck, lint, commit**

```bash
npm run typecheck && npm run lint
git add src/screens/SessionPlayer/GoalFanfare.tsx src/screens/SessionPlayer/GoalFanfare.test.tsx
git commit -m "feat(fanfare): the daily-goal overlay with rays, hallelujah and the day's line"
```

---

### Task 10: Wire the fanfare into the session player

**Files:**
- Modify: `src/screens/SessionPlayer/usePlayerData.ts`
- Modify: `src/screens/SessionPlayer/index.tsx`

Behaviour to reach:
- On `goalReached`, stop speech and the microphone, remember whether live listening was on, then open the overlay.
- On close, resume live listening if it was on. In tap + hands-free mode, start the next capture. Never resume while
  the page is hidden.
- If the session ended on the attempt that met the goal, go to the summary only after the overlay closes.
- Listen-first waits for the overlay to close, then reads the next sentence.
- The day's clip is preloaded while the goal is still ahead.

- [ ] **Step 1: Extend the player data** — in `src/screens/SessionPlayer/usePlayerData.ts`:

```ts
export interface PlayerData {
  run: SessionRun
  segments: Map<string, Segment>
  texts: Map<string, TextItem>
  /** Today's estimated reading time (drives the golden quarter-hour badge). */
  readingMsToday: number
  /** Today's daily goal is already met (no fanfare to prepare). */
  goalReachedToday: boolean
  /** Days with the goal met so far; today's fanfare is number `goalDays + 1` (DECISIONS #159). */
  goalDays: number
}
```

  In the query, add the count to the `Promise.all` and the two fields to the result:

```ts
    const [segments, texts, today, goalDays] = await Promise.all([
      db.segments.bulkGet(segmentIds),
      db.texts.bulkGet(textIds),
      db.dailyStats.get(dayKeyFor(Date.now(), dayStartHour)),
      db.dailyStats.filter((d) => d.goalReached).count(),
    ])
```

```ts
      readingMsToday: today?.readingMs ?? 0,
      goalReachedToday: today?.goalReached ?? false,
      goalDays,
```

- [ ] **Step 2: Wire the player** — in `src/screens/SessionPlayer/index.tsx`:

  1. Imports:

```ts
import { fanfarePlan } from '@/domain/feedback/fanfare'
import { playChime, preloadFanfare, unlockAudio } from '@/lib/sound'
import { GoalFanfare } from './GoalFanfare'
```

  2. Above `function Player`:

```ts
/** The fanfare on screen, and what to give back when it closes (DECISIONS #159). */
interface FanfareState {
  goalDays: number
  /** Live listening was on: start it again. */
  resumeLive: boolean
  /** Tap mode hands-free: listen for the next sentence. */
  resumeTap: boolean
}
```

  3. With the other `useState`/`useRef` hooks in `Player`:

```ts
  const [fanfare, setFanfare] = useState<FanfareState | null>(null)
  /** Read by callbacks that outlive a render (verdicts, timers). */
  const fanfareRef = useRef<FanfareState | null>(null)
  /** The run ended while the fanfare played: go to the summary once it closes. */
  const finishAfterFanfare = useRef(false)
```

  4. After `finish` is defined:

```ts
  /** Ends the run — after the fanfare when one is playing, which the summary would otherwise cut short. */
  const finishWhenCelebrated = async () => {
    if (fanfareRef.current) finishAfterFanfare.current = true
    else await finish()
  }

  // Today's fanfare is fetched while the goal is still ahead, so it starts at once (DECISIONS #159).
  useEffect(() => {
    if (app.sounds && !data.goalReachedToday) preloadFanfare(fanfarePlan(data.goalDays + 1))
  }, [app.sounds, data.goalReachedToday, data.goalDays])
```

  5. In `record`, replace the `playChime(...)` line with:

```ts
      if (outcome.goalReached) openFanfare(outcome.goalDays ?? data.goalDays + 1)
      else if (app.sounds) playChime(outcome.levelUp ? 'goal' : outcome.textCompleted ? 'text' : 'sentence', Math.max(0, combo - 1))
```

  6. In the live `onVerdict`, replace `await finish()` with `await finishWhenCelebrated()`. In `onTapResult`, replace
     the two lines after `const ended = …` with:

```ts
      if (ended) await finishWhenCelebrated()
      else if (result.accepted && app.handsFree && !app.listenFirst && !fanfareRef.current) later(() => void capture.start(), AUTO_LISTEN_DELAY_MS)
```

  7. After `stopAll` is defined (both `liveSession` and `capture` exist by then):

```ts
  /** The daily goal is met: pause the microphone as listen-first does, and celebrate (DECISIONS #159). */
  const openFanfare = (goalDays: number) => {
    const state: FanfareState = {
      goalDays,
      resumeLive: live && liveSession.phase !== 'idle',
      resumeTap: !live && app.handsFree && !app.listenFirst,
    }
    fanfareRef.current = state
    spokenIndex.current = -1 // listen-first reads the next sentence once the fanfare is over
    stopAll()
    setFanfare(state)
  }

  const closeFanfare = () => {
    const state = fanfareRef.current
    fanfareRef.current = null
    setFanfare(null)
    if (finishAfterFanfare.current) return void finish()
    // Never open the microphone in the background (the overlay may close by itself while the page is hidden).
    if (document.visibilityState === 'hidden') return
    if (state?.resumeLive) void liveSession.start()
    else if (state?.resumeTap) later(() => void capture.start(), AUTO_LISTEN_DELAY_MS)
  }
```

  `spokenIndex` is declared further down, with listen-first. Move its declaration
  (`const spokenIndex = useRef(-1)`) up next to the other refs, so `openFanfare` reads it after initialisation.

  8. In `readAloud`, right after `setSpeaking(false)`:

```ts
    // The goal was met while this was read: the fanfare gives the microphone back when it closes.
    if (fanfareRef.current) return
```

  9. Make listen-first wait for the overlay. Change the effect to:

```ts
  useEffect(() => {
    if (!app.listenFirst || finished || fanfare || spokenIndex.current === index) return
    spokenIndex.current = index
    void readAloudRef.current(true)
  }, [app.listenFirst, finished, index, fanfare])
```

  10. At the end of the returned JSX, after the leave `<Dialog …/>`:

```tsx
      {fanfare && <GoalFanfare goalDays={fanfare.goalDays} sounds={app.sounds} onClose={closeFanfare} />}
```

- [ ] **Step 3: Typecheck, lint, run unit tests**

Run: `npm run typecheck && npm run lint && npm run test -- --run`
Expected: clean / PASS.

- [ ] **Step 4: See it work in the app** (use the `run` skill or the dev server):

```bash
npm run dev
```

Open `http://localhost:5173/teleo/` and set the daily goal to 10 in Settings. Start a session of 10+ sentences and
say them, or use tap mode. At sentence 10 check that:
- the overlay appears with turning rays;
- the harp, then the brass, then the clip play;
- the microphone indicator is off;
- *Amen, dalej* closes the overlay and live listening resumes.

Then check reduced motion: in DevTools → Rendering → *Emulate prefers-reduced-motion*, the rays stand still.

- [ ] **Step 5: Commit**

```bash
git add src/screens/SessionPlayer/usePlayerData.ts src/screens/SessionPlayer/index.tsx
git commit -m "feat(fanfare): celebrate the daily goal in the player, with the microphone paused"
```

---

### Task 11: End-to-end tests

**Files:**
- Modify: `e2e/fakeSpeech.ts` (helper `closeFanfare`)
- Modify: `e2e/session.spec.ts` (new test)
- Modify: any spec whose session crosses the daily goal (default 10 sentences) and now waits on the overlay

- [ ] **Step 1: Add the helper** — append to `e2e/fakeSpeech.ts`:

```ts
/** Closes the daily-goal fanfare (DECISIONS #159); it opens when a session crosses the goal — 10 sentences by default. */
export async function closeFanfare(page: Page) {
  await page.getByRole('button', { name: /^(Amen, dalej|Amen, onwards)$/ }).click({ timeout: 60_000 })
  await expect(page.getByTestId('goal-fanfare')).toHaveCount(0)
}
```

- [ ] **Step 2: Write the e2e test** — in `e2e/session.spec.ts`, import `closeFanfare` and add this test to the
  Polish `describe` that holds the hands-free session tests (it uses `startPrayers`: 24 sentences, goal 10):

```ts
  test('the daily goal plays the fanfare, pauses the microphone and listens again after Amen (DECISIONS #159)', async ({ page }, testInfo) => {
    test.setTimeout(180_000)
    await installFakeSpeech(page, { live: true, wordDelayMs: 25 })
    await finishOnboarding(page)
    await startPrayers(page)
    await page.getByRole('button', { name: 'Mów' }).click()
    await page.getByRole('button', { name: 'Rozumiem – dalej' }).click()

    const fanfare = page.getByTestId('goal-fanfare')
    await expect(fanfare.getByRole('heading', { name: 'Cel dzienny osiągnięty! Alleluja!' })).toBeVisible({ timeout: 60_000 })
    await expect(fanfare.getByText('+50 XP')).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('fanfare.png') })
    const startsDuringFanfare = await page.evaluate(() => (window as unknown as { __fakeSpeech: { started: number } }).__fakeSpeech.started)

    await closeFanfare(page)
    // The live recognition starts again by itself: no tap on the microphone.
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __fakeSpeech: { started: number } }).__fakeSpeech.started))
      .toBeGreaterThan(startsDuringFanfare)
    await page.waitForURL(/summary$/, { timeout: 120_000 })
    await expect(page.getByText('24/24')).toBeVisible()
  })
```

- [ ] **Step 3: Run the new test**

Run: `npx playwright test e2e/session.spec.ts -g "daily goal plays the fanfare"`
Expected: PASS on all four projects.

- [ ] **Step 4: Run the whole e2e suite and fix the specs that cross the goal**

Run: `npm run test:e2e`

Any test whose session says 10+ sentences now meets the fanfare. It closes by itself, but only after the music
(up to ~18 s), and it covers the microphone button in tap mode. For each failing or timing-out test:
1. Read the failure. If it waits on the player or summary after sentence 10, add `await closeFanfare(page)` right
   after the point where the 10th sentence is accepted. In hands-free flows, put it just before the next assertion.
   In tap flows, put it before the next microphone click.
2. Re-run that spec alone: `npx playwright test e2e/<spec>.ts`.

Known candidates: `e2e/session.spec.ts` — the PL hands-free session, the strict run and the EN *Morning
affirmations*, which ends exactly on sentence 10, so the summary waits for the overlay. Others to check:
`e2e/player.spec.ts`, `e2e/tasks.spec.ts`, `e2e/data.spec.ts`, `e2e/install.spec.ts`.

Expected at the end: the same pass/skip counts as before this branch, plus the new test (before: 192 passed,
12 skipped).

- [ ] **Step 5: Commit**

```bash
git add e2e
git commit -m "test(e2e): the daily-goal fanfare pauses and resumes listening; sessions close it"
```

---

### Task 12: Decisions, changelog, project brief; full verification; local merge

**Files:**
- Modify: `docs/DECISIONS.md` (append a section with #158 and #159)
- Modify: `CHANGELOG.md` (Unreleased → Added)
- Modify: `CLAUDE.md` (key modules: one line)

- [ ] **Step 1: Append to `docs/DECISIONS.md`**:

```markdown
## Humorous achievements and the daily-goal fanfare (owner request, 2026-12-10)

158. **Every achievement has a funny name and a quip; 37 new ones reward frequency, repetitions and regularity.**
    Rule ids do not change, so no unlock is lost; each rule now has `name`, `desc` (the plain condition, so progress
    stays readable) and `quip` (shown once unlocked: gallery, summary, text page). Warm, biblical humour that laughs
    with the person, never at prayer, God, Scripture or the saints; no preachers (#134). Polish names and quips use no
    gendered verb forms (a test rejects *-łeś/-łaś/-łem/-łam*), because every grammatical form shares them.
    - **New metrics derive from rows Teleo already keeps** (`dailyStats`, `textStats`): goal streak (a frozen day
      bridges, as for the streak), active days, full calendar months (frozen days do not count), Sundays, days with
      morning and evening, most sessions in a day, total full repetitions, frozen days. The one new measure — a
      text's repetitions in one day — is two optional `TextStats` fields (`dayRepetitions`, `bestDayRepetitions`),
      counted from this version on; old rows and backups stay valid; no Dexie version.
    - **New rules sit next to their relatives** in `rules.json`, in rising thresholds; no new category.
    - **A veteran may unlock many at once** after the update: the player names three and counts the rest; the summary
      lists them all.

159. **Reaching the daily goal plays a fanfare: a harp, a brass call and a hallelujah or gospel clip.** The player
    pauses the microphone (as *listen first* does), shows a full-screen overlay — turning gilt rays, *Daily goal
    reached! Hallelujah!*, +50 XP, a line of the day — and gives the microphone back when it closes (*Amen*, a tap,
    Escape, or a second after the music). A session that ends on the goal goes to the summary after the overlay.
    - **Rotation without state**: clip = `(goalDays − 1) mod 4` (hallelujah and gospel in turn), harp transition and
      line by the same count (`src/domain/feedback/fanfare.ts`).
    - **Sounds are public domain, from Wikimedia Commons**, because Pixabay refuses automated downloads (Cloudflare
      challenge, not bypassed): the 1916 Edison *Hallelujah Chorus* (published 1916), *Gospel Train* by the US Navy Band
      Sea Chanters (a US government work) and two harp glissandos released by their author. Rejected: the 1953
      Scherchen *Messiah* (protected in the US until 2063 under the Music Modernization Act), a "closing bars" file with
      unknown performer rights, CC BY-SA recordings (attribution and share-alike).
    - **`npm run sounds`** (dev only, ffmpeg) downloads politely into `node_modules/.cache/teleo-sounds`, cuts, cleans
      the 1916 record (high-pass, low-pass, FFT denoise), fades, normalises (−16 LUFS music, −20 LUFS harp, −1.5 dBTP)
      and writes six MP3s (~465 KB) to `public/sounds/`, committed and precached for offline use.
    - **Without sound** (setting off, audio unavailable, clip not loaded) the overlay shows for five seconds, with the
      old goal chime when sounds are on; under `prefers-reduced-motion` the rays stand still.
```

- [ ] **Step 2: Add to `CHANGELOG.md`**, first bullets under `## Unreleased` → `### Added`:

```markdown
- **Hallelujah!** Reaching your daily goal now plays a short fanfare — a harp, trumpets and a hallelujah or gospel
  choir, a different one each day — while the microphone takes a break. *Amen, onwards* carries on.
- **Achievements with a sense of humour.** Every achievement has a new name and a one-line joke you see once you
  earn it — *Forty Days in the Desert*, *The Whole Psalter in a Day*, *The Prodigal Returns* — and 37 new ones reward
  coming back: days with prayer, full months, Sundays, morning and evening, a prayer said ten times in one day, a
  hundred amens and more.
```

- [ ] **Step 3: Add one line to `CLAUDE.md`** under *Layout & conventions*, after the gamification-related bullet
  (or after the *Daily tasks* bullet if there is none):

```markdown
- Achievements (DECISIONS #158–#159): rules in `src/domain/gamification/rules.json` (ids never change), copy
  `achievements.<id>.{name,desc,quip}` (no gendered forms in PL names/quips — test). Daily-goal fanfare: pure plan in
  `src/domain/feedback/fanfare.ts`, playback in `src/lib/sound.ts`, overlay `src/screens/SessionPlayer/GoalFanfare.tsx`;
  sounds in `public/sounds/` are built by `npm run sounds` (`scripts/build-sounds.mjs`, public-domain Commons sources).
```

- [ ] **Step 4: Full verification** (all must pass; quote failures exactly if any):

```bash
npm run typecheck
npm run lint
npm run test -- --run
npm run build
npm run test:e2e
```

Expected:
- typecheck and lint: clean.
- unit tests: all pass. Before this branch there were 1364; expect more now.
- build: succeeds, and `dist/sw.js` lists `sounds/*.mp3`.
- e2e: no failures.

- [ ] **Step 5: Commit the docs**

```bash
git add docs/DECISIONS.md CHANGELOG.md CLAUDE.md
git commit -m "docs: humorous achievements and the daily-goal fanfare (DECISIONS #158, #159)"
```

- [ ] **Step 6: Merge into local `main`** (no push — the owner pushes on request):

```bash
git switch main
git merge --no-ff humorous-achievements -m "Merge branch 'humorous-achievements'"
git log --oneline -3
```

Expected: the merge commit on top of `22b67db`.

---

## Self-review notes

- **Spec coverage**:

  | Spec | Covered in |
  |---|---|
  | §1 — three texts per rule, house rules, rename of all 65 | Task 2 (copy + tests), Task 5 (display) |
  | §2 — 37 rules, new metrics, `TextStats` fields, backup validator, categories, three-lines cap | Tasks 3, 4, 5 |
  | §3 — microphone pause/resume, overlay, harp + brass + clip, rotation, fallback without sound, reduced motion, preload, auto-close | Tasks 6, 8, 9, 10 |
  | Sounds, licences, build script, precache | Task 7 |
  | §4 — e2e | Task 11 |
  | §4 — DECISIONS and CHANGELOG | Task 12 |

- **Decisions made in the plan that the spec left open** are recorded in DECISIONS #159:
  - a session that ends on the goal goes to the summary only after the overlay;
  - the overlay stays 4 + 1 s without sound;
  - the source cache lives in `node_modules/.cache`;
  - the music is silenced when the page is hidden.
- **Names are consistent across tasks**:
  - `nextDayRepetitions` (Task 1, used in Task 3);
  - `goalDays` on `ProgressOutcome` (Task 3, used in Task 10);
  - `FanfarePlan` / `fanfarePlan` / `FANFARE_TIMING` / `FANFARE_QUIPS` (Task 6, used in 8, 9, 10);
  - `FanfareHandle` / `playFanfare` / `preloadFanfare` (Task 8, used in 9, 10);
  - `achievementQuip` (Task 2, used in 5), `fanfareQuip` (Task 6, used in 9).
