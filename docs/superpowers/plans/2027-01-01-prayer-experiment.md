# Prayer Experiment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A prayer experiment: one prayer (or novena) said every day for a fixed calendar period, closed by a timed moment for a personal request, with one note per day.

**Architecture:** Pure rules in `src/domain/experiment/`, one Dexie table `experiments` (v14), a service that starts an ordinary run of one or two items (the real prayer, then a hidden one-sentence text `[… intention]`), and the day counted inside `finishRun`. Screens under `src/screens/Experiments/`. The player changes in one line: the closing button's label.

**Tech Stack:** TypeScript strict, Vitest (Node env for domain, `fake-indexeddb` for services), Dexie 4, React 19, react-router 8, i18next, Playwright.

**Spec:** `docs/superpowers/specs/2027-01-01-prayer-experiment-design.md`. Branch: `prayer-experiment`.

**Conventions that bind every task** (from `CLAUDE.md`): code and comments in English; `@/` imports; no `enum`; UI strings only through i18n keys present in both `src/i18n/en.json` and `src/i18n/pl.json`; one lit (primary) button per screen; 44 px touch targets; "sentence", never "segment", in copy. Service tests on a busy Mac can time out: if they do, run them alone (`npm run test -- --run src/services/experiments.test.ts`).

## File map

| File | Responsibility |
| --- | --- |
| `src/domain/experiment/rules.ts` (new) | Types and every rule: presets, standing, counting, novena day, request step, notes, grid, journal |
| `src/domain/experiment/rules.test.ts` (new) | Unit tests of the above |
| `src/db/types.ts`, `src/db/schema.ts` | `ExperimentRow`, `source: 'experiment'`, `SessionRun.experimentId`, table v14, `ALL_TABLES` |
| `src/domain/text/visibility.ts` | Hidden texts of an experiment are never listed |
| `src/domain/backup/validate.ts`, `src/services/backup.ts` | Backup carries the table; an experiment is "own data" |
| `src/services/sessions.ts` | `startRun({ kind: 'experiment' })` |
| `src/services/experiments.ts` (new) + test | Create, start a day, count, notes, stop, delete |
| `src/services/practice.ts` | Count the day in `finishRun`; no per-text achievements for hidden texts |
| `src/screens/SessionPlayer/index.tsx` | Closing button label |
| `src/screens/Experiments/` (new) | `index.tsx` list, `New.tsx` form, `Experiment.tsx` page, `ExperimentCard.tsx` (Today), `DayGrid.tsx`, `DayNote.tsx`, `useExperiments.ts` |
| `src/screens/SessionSummary/index.tsx`, `Today/index.tsx`, `TextDetail/index.tsx`, `Novenas/Novena.tsx`, `Library/index.tsx` | Entry points |
| `src/app/router.tsx`, `src/app/tabs.ts` | Routes; library tab lit |
| `e2e/experiment.spec.ts` (new), `e2e/smoke.spec.ts`, `e2e/data.spec.ts` | End-to-end |
| `docs/DECISIONS.md`, `CLAUDE.md` | #188 |

---

### Task 1: Rules — length, standing, counting

**Files:**
- Create: `src/domain/experiment/rules.ts`
- Test: `src/domain/experiment/rules.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
// src/domain/experiment/rules.test.ts
import { describe, expect, it } from 'vitest'
import { clampDays, experimentStanding, lastDay, presetsFor, withDayPrayed, type Experiment } from './rules'

const make = (over: Partial<Experiment> = {}): Experiment => ({
  id: 'e1',
  lang: 'en',
  title: 'Psalm 51',
  intention: 'peace at home',
  prayer: { kind: 'text', textId: 't1' },
  startDay: '2027-01-01',
  days: 7,
  prayed: [],
  notes: {},
  createdAt: 1,
  updatedAt: 1,
  ...over,
})

describe('length', () => {
  it('offers the five presets for an ordinary prayer', () => {
    expect(presetsFor()).toEqual([7, 15, 30, 60, 90])
  })
  it('offers whole rounds for a novena, never past a year', () => {
    expect(presetsFor(9)).toEqual([9, 27, 54, 90])
    expect(presetsFor(54)).toEqual([54, 162, 324])
  })
  it('clamps a custom length to 1–365 whole days', () => {
    expect(clampDays(0)).toBe(1)
    expect(clampDays(12.6)).toBe(13)
    expect(clampDays(9999)).toBe(365)
    expect(clampDays(Number.NaN)).toBe(1)
  })
  it('knows its last day', () => {
    expect(lastDay(make())).toBe('2027-01-07')
  })
})

describe('experimentStanding', () => {
  it('starts on day 1 with nothing prayed or missed', () => {
    expect(experimentStanding(make(), '2027-01-01')).toEqual({ state: 'active', day: 1, prayedToday: false, prayed: 0, missed: 0, left: 6 })
  })
  it('counts a gap for every past day not prayed, never today', () => {
    const e = make({ prayed: ['2027-01-01', '2027-01-03'] })
    expect(experimentStanding(e, '2027-01-04')).toEqual({ state: 'active', day: 4, prayedToday: false, prayed: 2, missed: 1, left: 3 })
  })
  it('knows today is prayed', () => {
    expect(experimentStanding(make({ prayed: ['2027-01-01'] }), '2027-01-01').prayedToday).toBe(true)
  })
  it('is still active on the last day and finished the day after', () => {
    expect(experimentStanding(make(), '2027-01-07')).toMatchObject({ state: 'active', day: 7, left: 0 })
    expect(experimentStanding(make({ prayed: ['2027-01-01'] }), '2027-01-08')).toEqual({ state: 'finished', day: 7, prayedToday: false, prayed: 1, missed: 6, left: 0 })
  })
  it('freezes on the day it was stopped', () => {
    const e = make({ prayed: ['2027-01-01'], stoppedDay: '2027-01-03' })
    expect(experimentStanding(e, '2027-01-20')).toEqual({ state: 'stopped', day: 3, prayedToday: false, prayed: 1, missed: 1, left: 0 })
  })
  it('survives a clock set back before the start', () => {
    expect(experimentStanding(make({ prayed: ['2027-01-01'] }), '2026-12-30')).toMatchObject({ state: 'active', day: 1, prayedToday: true, missed: 0 })
  })
})

describe('withDayPrayed', () => {
  it('adds today once', () => {
    const once = withDayPrayed(make(), '2027-01-02', 50)
    expect(once.prayed).toEqual(['2027-01-02'])
    expect(once.updatedAt).toBe(50)
    expect(withDayPrayed(once, '2027-01-02', 60)).toBe(once)
  })
  it('changes nothing after the period, after a stop, or before the start', () => {
    const e = make()
    expect(withDayPrayed(e, '2027-01-08', 5)).toBe(e)
    expect(withDayPrayed(e, '2026-12-31', 5)).toBe(e)
    const stopped = make({ stoppedDay: '2027-01-02' })
    expect(withDayPrayed(stopped, '2027-01-03', 5)).toBe(stopped)
  })
})
```

- [ ] **Step 2: Run to see it fail**

Run: `npm run test -- --run src/domain/experiment/rules.test.ts`
Expected: FAIL — cannot resolve `./rules`.

- [ ] **Step 3: Implement**

```ts
// src/domain/experiment/rules.ts
import { ownWordsSentence, isOwnWords } from '@/domain/text/ownWords'
import { addDays, diffDays } from '@/domain/time/dayKey'
import type { DayKey, Lang } from '@/domain/types'

/*
 * A prayer experiment (DECISIONS #188): one prayer or novena said every day of a fixed calendar period, closed by a
 * moment for one's own request, with a note per day. The period is calendar time: a missed day stays a gap and the
 * last day does not move. Pure module.
 */

export const EXPERIMENT_PRESETS = [7, 15, 30, 60, 90] as const
export const EXPERIMENT_DAYS = { min: 1, max: 365 } as const
export const NOTE_MAX = 2000
export const INTENTION_MAX = 200
/** Rounds of a novena offered as lengths. */
const ROUNDS = [1, 3, 6, 10] as const

export type ExperimentPrayer = { kind: 'text'; textId: string } | { kind: 'novena'; novenaId: string }

export interface Experiment {
  id: string
  lang: Lang
  /** The prayer's title when the experiment began: shown even when the prayer is gone. */
  title: string
  /** What is asked of God; may be empty. */
  intention: string
  prayer: ExperimentPrayer
  startDay: DayKey
  days: number
  /** Days on which the prayer was gone through to the end, in order. */
  prayed: DayKey[]
  notes: Record<DayKey, string>
  /** Set when it was ended early: the last day that counts. */
  stoppedDay?: DayKey
  createdAt: number
  updatedAt: number
}

export type ExperimentState = 'active' | 'finished' | 'stopped'

export interface ExperimentStanding {
  state: ExperimentState
  /** Today's day of the period, 1-based (the last day once it is over, the stop day once stopped). */
  day: number
  prayedToday: boolean
  prayed: number
  /** Past days of the period that were not prayed (today is never missed yet). */
  missed: number
  /** Days after today. */
  left: number
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function clampDays(days: number): number {
  return Number.isFinite(days) ? clamp(Math.round(days), EXPERIMENT_DAYS.min, EXPERIMENT_DAYS.max) : EXPERIMENT_DAYS.min
}

/** The lengths offered: the presets, or whole rounds of a novena of `novenaLength` days. */
export function presetsFor(novenaLength?: number): number[] {
  if (novenaLength === undefined) return [...EXPERIMENT_PRESETS]
  return ROUNDS.map((rounds) => rounds * novenaLength).filter((days) => days <= EXPERIMENT_DAYS.max)
}

export const lastDay = (e: Pick<Experiment, 'startDay' | 'days'>): DayKey => addDays(e.startDay, e.days - 1)

export function experimentStanding(e: Experiment, today: DayKey): ExperimentStanding {
  const elapsed = diffDays(today, e.startDay) + 1
  const state: ExperimentState = e.stoppedDay !== undefined ? 'stopped' : elapsed > e.days ? 'finished' : 'active'
  // The day that closes the count: the stop day, or today.
  const until = e.stoppedDay ?? today
  const untilNumber = diffDays(until, e.startDay) + 1
  const day = clamp(untilNumber, 1, e.days)
  const last = e.prayed.at(-1)
  // `>`: the clock was set back; the day is still prayed.
  const prayedToday = state === 'active' && last !== undefined && last >= today
  // Days wholly behind: all of them once over, else those before `until` (a stopped day itself is behind too).
  const behind = state === 'finished' ? e.days : clamp(untilNumber - (state === 'stopped' ? 0 : 1), 0, e.days)
  const prayedBehind = state === 'active' ? e.prayed.filter((key) => key < today).length : e.prayed.length
  return {
    state,
    day,
    prayedToday,
    prayed: e.prayed.length,
    missed: Math.max(0, behind - prayedBehind),
    left: state === 'active' ? e.days - day : 0,
  }
}

/** The experiment after today was prayed; the same object when that changes nothing. */
export function withDayPrayed(e: Experiment, today: DayKey, now: number): Experiment {
  const standing = experimentStanding(e, today)
  if (standing.state !== 'active' || standing.prayedToday || today < e.startDay) return e
  return { ...e, prayed: [...e.prayed, today], updatedAt: now }
}
```

(`ownWordsSentence` and `isOwnWords` are imported for Task 2; if oxlint complains about unused imports now, add them in Task 2 instead.)

- [ ] **Step 4: Run to see it pass**

Run: `npm run test -- --run src/domain/experiment/rules.test.ts`
Expected: PASS, all tests.

- [ ] **Step 5: Commit**

```bash
git add src/domain/experiment
git commit -m "feat(experiment): rules of the period — length, standing, counting a day"
```

---

### Task 2: Rules — novena day, request step, notes, grid, journal

**Files:**
- Modify: `src/domain/experiment/rules.ts`
- Test: `src/domain/experiment/rules.test.ts`

- [ ] **Step 1: Add the failing tests** (append to the test file; extend the import from `./rules` with `dayGrid, journal, needsRequestStep, novenaDayOf, requestSentence, withNote`)

```ts
describe('novenaDayOf', () => {
  it('follows the prayers said, not the calendar', () => {
    expect(novenaDayOf(make({ days: 27 }), 9, '2027-01-01')).toBe(1)
    // Two prayed, two days missed: the third day's words are due.
    expect(novenaDayOf(make({ days: 27, prayed: ['2027-01-01', '2027-01-02'] }), 9, '2027-01-05')).toBe(3)
  })
  it('begins again after the last day', () => {
    const prayed = Array.from({ length: 9 }, (_, i) => `2027-01-0${i + 1}`)
    expect(novenaDayOf(make({ days: 27, prayed }), 9, '2027-01-10')).toBe(1)
  })
  it('gives today’s day again once it is prayed', () => {
    expect(novenaDayOf(make({ days: 27, prayed: ['2027-01-01', '2027-01-02'] }), 9, '2027-01-02')).toBe(2)
  })
})

describe('the request step', () => {
  it('follows an ordinary prayer without a moment of its own', () => {
    expect(needsRequestStep({ kind: 'text', textId: 't' }, ['Our Father.', 'Amen.'])).toBe(true)
    expect(needsRequestStep({ kind: 'text', textId: 't' }, ['Our Father.', '[… name your request]'])).toBe(false)
    expect(needsRequestStep({ kind: 'novena', novenaId: 'n' }, ['Our Father.'])).toBe(false)
  })
  it('makes the intention a moment, whatever was typed', () => {
    expect(requestSentence('  peace   at home ', 'your request')).toBe('[… peace at home]')
    expect(requestSentence('healing [for Anna]', 'your request')).toBe('[… healing for Anna]')
    expect(requestSentence('   ', 'your request')).toBe('[… your request]')
    expect(requestSentence('x'.repeat(500), 'your request').length).toBe(200 + '[… ]'.length)
  })
})

describe('notes', () => {
  it('keeps one trimmed note per day and drops an empty one', () => {
    const noted = withNote(make(), '2027-01-01', '  slept well  ', '2027-01-02', 9)
    expect(noted.notes).toEqual({ '2027-01-01': 'slept well' })
    expect(noted.updatedAt).toBe(9)
    expect(withNote(noted, '2027-01-01', '   ', '2027-01-02', 10).notes).toEqual({})
  })
  it('cuts a note at 2000 characters', () => {
    expect(withNote(make(), '2027-01-01', 'a'.repeat(2500), '2027-01-01', 1).notes['2027-01-01']).toHaveLength(2000)
  })
  it('refuses a day ahead, before the start or after the period', () => {
    const e = make()
    expect(withNote(e, '2027-01-03', 'x', '2027-01-02', 1)).toBe(e)
    expect(withNote(e, '2026-12-31', 'x', '2027-01-02', 1)).toBe(e)
    expect(withNote(e, '2027-01-08', 'x', '2027-02-01', 1)).toBe(e)
  })
  it('still takes a note for a past day once the experiment is over', () => {
    expect(withNote(make(), '2027-01-07', 'last', '2027-02-01', 1).notes).toEqual({ '2027-01-07': 'last' })
  })
})

describe('dayGrid and journal', () => {
  const e = make({ days: 5, prayed: ['2027-01-01', '2027-01-03'], notes: { '2027-01-02': 'missed it' } })
  it('marks every day of the period', () => {
    expect(dayGrid(e, '2027-01-04')).toEqual(['prayed', 'missed', 'prayed', 'today', 'ahead'])
    expect(dayGrid(e, '2027-01-09')).toEqual(['prayed', 'missed', 'prayed', 'missed', 'missed'])
  })
  it('leaves days after a stop unmarked', () => {
    expect(dayGrid({ ...e, stoppedDay: '2027-01-03' }, '2027-01-09')).toEqual(['prayed', 'missed', 'prayed', 'ahead', 'ahead'])
  })
  it('lists the days so far, newest first, with their notes', () => {
    expect(journal(e, '2027-01-03')).toEqual([
      { day: '2027-01-03', number: 3, prayed: true, note: '' },
      { day: '2027-01-02', number: 2, prayed: false, note: 'missed it' },
      { day: '2027-01-01', number: 1, prayed: true, note: '' },
    ])
    expect(journal(e, '2027-03-01')).toHaveLength(5)
    expect(journal(e, '2026-12-25')).toEqual([])
  })
})
```

- [ ] **Step 2: Run to see it fail**

Run: `npm run test -- --run src/domain/experiment/rules.test.ts`
Expected: FAIL — `novenaDayOf` is not exported.

- [ ] **Step 3: Implement** (append to `rules.ts`)

```ts
/** The novena's day to pray: the rounds follow the prayers said; today's again once it is prayed. */
export function novenaDayOf(e: Experiment, novenaLength: number, today: DayKey): number {
  const said = e.prayed.length - (experimentStanding(e, today).prayedToday ? 1 : 0)
  return (said % novenaLength) + 1
}

/** An ordinary prayer is followed by a moment for the request, unless it holds a moment of its own. */
export const needsRequestStep = (prayer: ExperimentPrayer, sentences: readonly string[]): boolean =>
  prayer.kind === 'text' && !sentences.some(isOwnWords)

/** The closing moment's sentence: the intention (brackets would break the shape), or `fallback` when there is none. */
export function requestSentence(intention: string, fallback: string): string {
  const clean = intention.replace(/[[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, INTENTION_MAX)
  return ownWordsSentence(clean || fallback)
}

/** The experiment with `day`'s note set; the same object for a day outside the period or ahead. */
export function withNote(e: Experiment, day: DayKey, text: string, today: DayKey, now: number): Experiment {
  const end = lastDay(e)
  if (day < e.startDay || day > end || day > today) return e
  const note = text.trim().slice(0, NOTE_MAX)
  const notes = { ...e.notes }
  if (note) notes[day] = note
  else delete notes[day]
  return { ...e, notes, updatedAt: now }
}

export type DayMark = 'prayed' | 'missed' | 'today' | 'ahead'

/** Every day of the period, in order. */
export function dayGrid(e: Experiment, today: DayKey): DayMark[] {
  const prayed = new Set(e.prayed)
  const until = e.stoppedDay ?? today
  return Array.from({ length: e.days }, (_, index) => {
    const key = addDays(e.startDay, index)
    if (prayed.has(key)) return 'prayed'
    if (e.stoppedDay === undefined && key === today) return 'today'
    return key < until || (e.stoppedDay !== undefined && key === until) ? 'missed' : 'ahead'
  })
}

export interface JournalDay {
  day: DayKey
  number: number
  prayed: boolean
  note: string
}

/** The days from the first to today (or the last), newest first: the journal. */
export function journal(e: Experiment, today: DayKey): JournalDay[] {
  const end = today < lastDay(e) ? today : lastDay(e)
  const count = diffDays(end, e.startDay) + 1
  if (count <= 0) return []
  const prayed = new Set(e.prayed)
  return Array.from({ length: count }, (_, index) => {
    const number = count - index
    const day = addDays(e.startDay, number - 1)
    return { day, number, prayed: prayed.has(day), note: e.notes[day] ?? '' }
  })
}
```

Note on the stop-day test: `dayGrid({ ...e, stoppedDay: '2027-01-03' }, …)` expects day 3 `prayed` (it is in `prayed`), days 4–5 `ahead`. Day 2 is `missed` because `key < until`.

- [ ] **Step 4: Run to see it pass**

Run: `npm run test -- --run src/domain/experiment/rules.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/experiment
git commit -m "feat(experiment): the novena's day, the request step, notes, grid and journal"
```

---

### Task 3: Table, types, hidden-text visibility

**Files:**
- Modify: `src/db/types.ts`, `src/db/schema.ts`, `src/domain/text/visibility.ts`, `src/services/practice.ts:336`
- Test: `src/domain/text/visibility.test.ts`

- [ ] **Step 1: Failing test** — add to `src/domain/text/visibility.test.ts`, beside the novena case:

```ts
it('never lists the hidden texts of an experiment (DECISIONS #188)', () => {
  expect(isListedText({ source: 'experiment', lang: 'en' }, 'en')).toBe(false)
})
```

Run: `npm run test -- --run src/domain/text/visibility.test.ts` → FAIL (returns `true`).

- [ ] **Step 2: Types** — in `src/db/types.ts`:

```ts
import type { Experiment } from '@/domain/experiment/rules'
```

Change the `TextItem.source` union and its comment:

```ts
   * `experiment`: the request step or a novena day of a prayer experiment (DECISIONS #188), likewise.
   */
  source: 'builtin' | 'user' | 'bible' | 'course' | 'novena' | 'experiment'
```

In `SessionRun`, after `taskId`:

```ts
  /** Set for a day of a prayer experiment (DECISIONS #188): counted when the run is gone through. */
  experimentId?: string
```

At the end of the file, beside `NovenaRow`:

```ts
/** A prayer experiment (DECISIONS #188). */
export type ExperimentRow = Experiment
```

- [ ] **Step 3: Schema** — in `src/db/schema.ts`: import `ExperimentRow`; `SCHEMA_VERSION = 14`; add `'experiments'` to `LATER_THAN_V6`; declare the table; add the version; add to `ALL_TABLES` after `'novenas'`.

```ts
  declare experiments: EntityTable<ExperimentRow, 'id'>
```

```ts
    // v1.15: prayer experiments (DECISIONS #188; new table only).
    this.version(14).stores({
      experiments: 'id',
    })
```

- [ ] **Step 4: Visibility and achievements**

`src/domain/text/visibility.ts`:

```ts
  return text.source !== 'bible' && text.source !== 'course' && text.source !== 'novena' && text.source !== 'experiment' && !isRetiredText(text) && text.lang === lang
```

`src/services/practice.ts:336`:

```ts
    const perText = text.source !== 'bible' && text.source !== 'course' && text.source !== 'novena' && text.source !== 'experiment' && !isRetiredText(text)
```

- [ ] **Step 5: Run**

Run: `npm run typecheck && npm run test -- --run src/domain/text src/db`
Expected: the visibility test passes. Typecheck will fail in `src/domain/backup/validate.ts` (a `Record<BackupTable, Checker>` is now missing `experiments`) — that is Task 4. If typecheck fails anywhere else on the widened `source` union (a `switch` or a `Record` keyed by source), give `'experiment'` the same branch as `'novena'`.

- [ ] **Step 6: Commit** (together with Task 4, so every commit typechecks — do not commit yet).

---

### Task 4: Backups carry experiments

**Files:**
- Modify: `src/domain/backup/validate.ts`, `src/services/backup.ts`
- Test: `src/domain/backup/validate.test.ts`, `src/services/backup.test.ts`

- [ ] **Step 1: Failing tests** — in `src/domain/backup/validate.test.ts`, beside the novena test (line ~213; reuse its `backupWith` and `emptyData` helpers):

```ts
it('accepts experiments and rejects malformed ones with a precise path (DECISIONS #188)', () => {
  const row = {
    id: 'e1', lang: 'en', title: 'Psalm 51', intention: 'peace', prayer: { kind: 'text', textId: 't1' },
    startDay: '2027-01-01', days: 30, prayed: ['2027-01-01'], notes: { '2027-01-01': 'calm' }, createdAt: 1, updatedAt: 2,
  }
  expect(validateBackup(backupWith({ ...emptyData(), experiments: [row] })).ok).toBe(true)
  expect(validateBackup(backupWith({ ...emptyData(), experiments: [{ ...row, stoppedDay: '2027-01-05', prayer: { kind: 'novena', novenaId: 'st-jude' } }] })).ok).toBe(true)
  expect(validateBackup(backupWith({ ...emptyData(), experiments: [{ ...row, days: 0 }] }))).toMatchObject({ ok: false, path: 'data.experiments[0].days' })
  expect(validateBackup(backupWith({ ...emptyData(), experiments: [{ ...row, prayer: { kind: 'text' } }] }))).toMatchObject({ ok: false, path: 'data.experiments[0].prayer' })
  expect(validateBackup(backupWith({ ...emptyData(), experiments: [{ ...row, notes: { soon: 'x' } }] }))).toMatchObject({ ok: false, path: 'data.experiments[0].notes' })
})
```

Also extend the existing "old file" test (line ~209) with:

```ts
    expect(result.ok && result.backup.data.experiments).toEqual([])
```

If `emptyData()` is typed by `BackupData` and lists every optional table, add `experiments: []` to it.

Run: `npm run test -- --run src/domain/backup/validate.test.ts` → FAIL.

- [ ] **Step 2: Validator** — in `src/domain/backup/validate.ts`:

Add `'experiments'` to `OPTIONAL_BACKUP_TABLES`, `experiments?: ExperimentRow[]` to `BackupData` (import the type from `@/db/types`), widen the text `source` enum to include `'experiment'` (find `enumOf(` with `'novena'` in the `texts` checker), allow `experimentId` on a run (in the `sessionRuns` checker add `['experimentId', optional(string_)]` beside `taskId`), then add beside `novenas`:

```ts
const DAY_KEY_SHAPE = /^\d{4}-\d{2}-\d{2}$/
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

const experimentPrayer: Checker = leaf(
  (v) =>
    isRecord(v) &&
    ((v.kind === 'text' && typeof v.textId === 'string' && v.textId.length > 0) ||
      (v.kind === 'novena' && typeof v.novenaId === 'string' && v.novenaId.length > 0)),
)

const experimentNotes: Checker = leaf(
  (v) => isRecord(v) && Object.entries(v).every(([key, note]) => DAY_KEY_SHAPE.test(key) && typeof note === 'string' && note.length <= NOTE_MAX),
)

const experiments: Checker = objectFields([
  ['id', string_],
  ['lang', enumOf('pl', 'en')],
  ['title', string_],
  ['intention', string_],
  ['prayer', experimentPrayer],
  ['startDay', dayKey],
  ['days', leaf((v) => isInt(v) && v >= EXPERIMENT_DAYS.min && v <= EXPERIMENT_DAYS.max)],
  ['prayed', arrayOf(dayKey)],
  ['notes', experimentNotes],
  ['stoppedDay', optional(dayKey)],
  ['createdAt', finiteNumber],
  ['updatedAt', finiteNumber],
])
```

with `import { EXPERIMENT_DAYS, NOTE_MAX } from '@/domain/experiment/rules'`, and `experiments,` added to `OPTIONAL_ROW_CHECKERS`. If the file already has an `isRecord`-like helper, use it instead of declaring one.

- [ ] **Step 3: Own data** — in `src/services/backup.ts`:

`hasOwnData`: add `db.experiments.count(),` to the list and "an experiment" to its comment.
`changedSince`: add to the first `Promise.all`:

```ts
    db.experiments.filter((experiment) => experiment.updatedAt > since).count(),
```

In the device summary below (the `Promise.all` with `db.novenas.count()` near line 94), leave the summary shape alone: experiments are not shown in a backup's summary in this version.

Add a test to `src/services/backup.test.ts`, following its existing export/import round-trip test: put one experiment row with a note, export, wipe, import, and expect `await db.experiments.toArray()` to equal the row; and `expect(await hasOwnData()).toBe(true)` with only an experiment in the database.

- [ ] **Step 4: Run**

Run: `npm run typecheck && npm run test -- --run src/domain/backup src/services/backup.test.ts src/domain/text`
Expected: PASS, typecheck clean.

- [ ] **Step 5: Commit**

```bash
git add src/db src/domain/text src/domain/backup src/services/backup.ts src/services/backup.test.ts src/services/practice.ts
git commit -m "feat(experiment): the experiments table, in backups, with hidden texts never listed"
```

---

### Task 5: `startRun` for an experiment

**Files:**
- Modify: `src/services/sessions.ts`
- Test: `src/services/sessions.test.ts`

- [ ] **Step 1: Failing test** — add to `src/services/sessions.test.ts` (use the file's own helper for creating a text; `createText` from `./texts` is what `favorites.test.ts` uses):

```ts
it('starts a run for an experiment from the items it is given (DECISIONS #188)', async () => {
  const first = await createText({ title: 'Psalm', type: 'prayer', lang: 'en', body: 'Have mercy on me. Wash me.', splitMode: 'sentence', tags: [] })
  const second = await createText({ title: 'Request', type: 'prayer', lang: 'en', body: '[… peace at home]', splitMode: 'sentence', tags: [] })
  const run = await startRun({ kind: 'experiment', experimentId: 'e1', title: 'Psalm', items: [{ textId: first.id, repeat: 1 }, { textId: second.id, repeat: 1 }] })
  expect(run.experimentId).toBe('e1')
  expect(run.title).toBe('Psalm')
  expect(run.plan.map((entry) => entry.textId)).toEqual([first.id, first.id, second.id])
  expect(run.mode).toBe('read')
  expect(run.textId).toBeUndefined()
})
```

(Match `createText`'s real input shape as used elsewhere in this test file.)

Run: `npm run test -- --run src/services/sessions.test.ts` → FAIL (type error / unknown kind).

- [ ] **Step 2: Implement** — in `src/services/sessions.ts`:

```ts
export type StartRunInput =
  | { kind: 'template'; templateId: string; memoryLevel?: MemoryLevel }
  | { kind: 'text'; textId: string; memoryLevel?: MemoryLevel }
  /** A daily task: its text, repeated for what is left of today's target (at least once). */
  | { kind: 'task'; taskId: string; memoryLevel?: MemoryLevel }
  | { kind: 'daily'; title: string }
  /** A day of a prayer experiment (DECISIONS #188): the prayer, then the moment for the request. */
  | { kind: 'experiment'; experimentId: string; title: string; items: TemplateItem[] }
```

In `startRun`, declare `let experimentId: string | undefined` with the others, and add the branch before the final `else`:

```ts
  } else if (input.kind === 'experiment') {
    items = input.items
    title = input.title
    experimentId = input.experimentId
  } else {
```

Replace the two `input.kind !== 'daily' && input.memoryLevel` expressions by one constant above the `run` literal:

```ts
  const memoryLevel = 'memoryLevel' in input ? input.memoryLevel : undefined
```

and in the literal:

```ts
    ...(taskId ? { taskId } : {}),
    ...(experimentId ? { experimentId } : {}),
```

```ts
    mode: memoryLevel ? 'memory' : 'read',
    ...(memoryLevel ? { memoryLevel } : {}),
```

- [ ] **Step 3: Run**

Run: `npm run typecheck && npm run test -- --run src/services/sessions.test.ts`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/services/sessions.ts src/services/sessions.test.ts
git commit -m "feat(experiment): a run that belongs to an experiment"
```

---

### Task 6: The experiments service

**Files:**
- Create: `src/services/experiments.ts`
- Test: `src/services/experiments.test.ts`

- [ ] **Step 1: Failing tests** — copy the database set-up (`fake-indexeddb`, reset between tests, settings seeding) from the top of `src/services/novenas.test.ts`, then:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/schema'
import type { NovenaFile } from '@/domain/novena/types'
import { createExperiment, deleteExperiment, ExperimentError, saveExperimentNote, startExperimentDay, stopExperiment, updateIntention } from './experiments'
import { createText } from './texts'

const DAY = 24 * 60 * 60 * 1000
const T0 = new Date(2027, 0, 1, 12).getTime()

const novena: NovenaFile = {
  id: 'st-test', lang: 'en', days: 3,
  texts: [{ sentences: ['Saint Test, pray for us.', '[… name your request]', 'Amen.'] }],
} as NovenaFile

const prayer = (body: string) => createText({ title: 'Psalm', type: 'prayer', lang: 'en', body, splitMode: 'sentence', tags: [] })

describe('experiments', () => {
  it('creates an experiment starting today', async () => {
    const text = await prayer('Have mercy on me. Wash me.')
    const e = await createExperiment({ prayer: { kind: 'text', textId: text.id }, title: text.title, days: 30, intention: '  peace  ' }, T0)
    expect(e).toMatchObject({ lang: 'en', title: 'Psalm', intention: 'peace', startDay: '2027-01-01', days: 30, prayed: [], notes: {} })
    expect(await db.experiments.get(e.id)).toEqual(e)
  })

  it('refuses a prayer that is not there', async () => {
    await expect(createExperiment({ prayer: { kind: 'text', textId: 'nope' }, title: 'x', days: 7, intention: '' }, T0)).rejects.toMatchObject({ code: 'noPrayer' })
  })

  it('plays the prayer, then a hidden moment holding the intention', async () => {
    const text = await prayer('Have mercy on me. Wash me.')
    const e = await createExperiment({ prayer: { kind: 'text', textId: text.id }, title: text.title, days: 7, intention: 'peace at home' }, T0)
    const run = await startExperimentDay(e.id, { fallbackPrompt: 'your request' }, T0)
    const request = await db.texts.get(`experiment:${e.id}.request`)
    expect(request).toMatchObject({ source: 'experiment', lang: 'en', body: '[… peace at home]' })
    expect(run.experimentId).toBe(e.id)
    expect(run.plan.map((entry) => entry.textId)).toEqual([text.id, text.id, request!.id])
  })

  it('rewrites the moment when the intention changes, keeping one sentence', async () => {
    const text = await prayer('Have mercy on me.')
    const e = await createExperiment({ prayer: { kind: 'text', textId: text.id }, title: text.title, days: 7, intention: 'peace' }, T0)
    await startExperimentDay(e.id, { fallbackPrompt: 'your request' }, T0)
    await updateIntention(e.id, 'healing', T0 + 1)
    await startExperimentDay(e.id, { fallbackPrompt: 'your request' }, T0 + 2)
    const id = `experiment:${e.id}.request`
    expect((await db.texts.get(id))?.body).toBe('[… healing]')
    expect((await db.segments.where('textId').equals(id).toArray()).filter((s) => !s.archived).map((s) => s.content)).toEqual(['[… healing]'])
  })

  it('adds no step to a prayer with a moment of its own', async () => {
    const text = await prayer('Have mercy on me. [… name your request]')
    const e = await createExperiment({ prayer: { kind: 'text', textId: text.id }, title: text.title, days: 7, intention: 'peace' }, T0)
    const run = await startExperimentDay(e.id, { fallbackPrompt: 'your request' }, T0)
    expect(new Set(run.plan.map((entry) => entry.textId))).toEqual(new Set([text.id]))
    expect(await db.texts.get(`experiment:${e.id}.request`)).toBeUndefined()
  })

  it('prays a novena in its own hidden text and leaves the novenas table alone', async () => {
    const e = await createExperiment({ prayer: { kind: 'novena', novenaId: 'st-test' }, title: 'Novena to St Test', days: 9, intention: '' }, T0)
    const run = await startExperimentDay(e.id, { fallbackPrompt: 'your request', novena: { file: novena, titleOf: (day) => `Novena · day ${day}` } }, T0)
    const text = await db.texts.get(`experiment:${e.id}.novena.0`)
    expect(text).toMatchObject({ source: 'experiment', title: 'Novena · day 1' })
    expect(text?.novena).toBeUndefined()
    expect(run.plan).toHaveLength(3)
    expect(await db.novenas.count()).toBe(0)
  })

  it('does not start once the period is over or the experiment is stopped', async () => {
    const text = await prayer('Have mercy on me.')
    const e = await createExperiment({ prayer: { kind: 'text', textId: text.id }, title: text.title, days: 7, intention: '' }, T0)
    await expect(startExperimentDay(e.id, { fallbackPrompt: 'r' }, T0 + 7 * DAY)).rejects.toBeInstanceOf(ExperimentError)
    await stopExperiment(e.id, T0 + DAY)
    expect((await db.experiments.get(e.id))?.stoppedDay).toBe('2027-01-02')
    await expect(startExperimentDay(e.id, { fallbackPrompt: 'r' }, T0 + 2 * DAY)).rejects.toMatchObject({ code: 'ended' })
  })

  it('keeps a note per day, never for a day ahead', async () => {
    const text = await prayer('Have mercy on me.')
    const e = await createExperiment({ prayer: { kind: 'text', textId: text.id }, title: text.title, days: 7, intention: '' }, T0)
    await saveExperimentNote(e.id, '2027-01-01', 'calm evening', T0 + DAY)
    await saveExperimentNote(e.id, '2027-01-05', 'too early', T0 + DAY)
    expect((await db.experiments.get(e.id))?.notes).toEqual({ '2027-01-01': 'calm evening' })
  })

  it('deletes the experiment with its hidden texts and their sentences, never the prayer', async () => {
    const text = await prayer('Have mercy on me.')
    const e = await createExperiment({ prayer: { kind: 'text', textId: text.id }, title: text.title, days: 7, intention: 'peace' }, T0)
    await startExperimentDay(e.id, { fallbackPrompt: 'r' }, T0)
    await deleteExperiment(e.id)
    expect(await db.experiments.count()).toBe(0)
    expect(await db.texts.get(`experiment:${e.id}.request`)).toBeUndefined()
    expect(await db.segments.where('textId').equals(`experiment:${e.id}.request`).count()).toBe(0)
    expect(await db.texts.get(text.id)).toBeDefined()
  })
})
```

Run: `npm run test -- --run src/services/experiments.test.ts` → FAIL (module missing).

- [ ] **Step 2: Implement**

```ts
// src/services/experiments.ts
import { joinSegments } from '@/content'
import { db } from '@/db/schema'
import type { ExperimentRow, SessionRun, TextItem } from '@/db/types'
import {
  clampDays,
  experimentStanding,
  INTENTION_MAX,
  needsRequestStep,
  novenaDayOf,
  requestSentence,
  withDayPrayed,
  withNote,
  type ExperimentPrayer,
} from '@/domain/experiment/rules'
import { daySentences, novenaDays, textIndexOf } from '@/domain/novena/progress'
import type { NovenaFile } from '@/domain/novena/types'
import type { TemplateItem } from '@/domain/session/types'
import { dayKeyFor } from '@/domain/time/dayKey'
import type { DayKey, Lang } from '@/domain/types'
import { newId } from '@/lib/id'
import { startRun } from './sessions'
import { readSettings } from './settings'
import { getActiveSegments, newSegment, replaceSegments } from './texts'

/*
 * Prayer experiments (DECISIONS #188): the rows, the hidden texts a day needs, and the run that prays it. Rules live in
 * `src/domain/experiment/rules.ts`.
 */

export type ExperimentErrorCode = 'noPrayer' | 'notFound' | 'ended'

export class ExperimentError extends Error {
  readonly code: ExperimentErrorCode
  constructor(code: ExperimentErrorCode) {
    super(`Experiment error: ${code}`)
    this.name = 'ExperimentError'
    this.code = code
  }
}

const cleanIntention = (intention: string): string => intention.replace(/\s+/g, ' ').trim().slice(0, INTENTION_MAX)

export interface ExperimentInput {
  prayer: ExperimentPrayer
  /** The prayer's title, kept in the row. */
  title: string
  days: number
  intention: string
}

export async function createExperiment(input: ExperimentInput, now = Date.now()): Promise<ExperimentRow> {
  const { app } = await readSettings()
  let lang: Lang = app.uiLang
  if (input.prayer.kind === 'text') {
    const text = await db.texts.get(input.prayer.textId)
    if (!text) throw new ExperimentError('noPrayer')
    lang = text.lang
  } else if (!input.prayer.novenaId) {
    throw new ExperimentError('noPrayer')
  }
  const row: ExperimentRow = {
    id: newId(),
    lang,
    title: input.title,
    intention: cleanIntention(input.intention),
    prayer: input.prayer,
    startDay: dayKeyFor(now, app.dayStartHour),
    days: clampDays(input.days),
    prayed: [],
    notes: {},
    createdAt: now,
    updatedAt: now,
  }
  await db.experiments.add(row)
  return row
}

const hiddenPrefix = (id: string) => `experiment:${id}.`
export const requestTextId = (id: string) => `${hiddenPrefix(id)}request`
export const experimentNovenaTextId = (id: string, textIndex: number) => `${hiddenPrefix(id)}novena.${textIndex}`

/** Writes (or rewrites) a hidden text of an experiment: never listed, never a text one repeats. */
async function writeHidden(id: string, lang: Lang, title: string, sentences: string[], now: number): Promise<TextItem> {
  const body = joinSegments(sentences, 'sentence')
  return db.transaction('rw', [db.texts, db.segments, db.attempts, db.sessionRuns], async () => {
    const existing = await db.texts.get(id)
    if (existing) {
      const updated: TextItem = { ...existing, title, body, updatedAt: now }
      if (existing.body !== body) await replaceSegments(id, sentences)
      await db.texts.put(updated)
      return updated
    }
    const text: TextItem = {
      id,
      title,
      type: 'prayer',
      lang,
      body,
      source: 'experiment',
      tags: [],
      archived: false,
      splitMode: 'sentence',
      createdAt: now,
      updatedAt: now,
    }
    await db.texts.add(text)
    await db.segments.bulkAdd(sentences.map((content, order) => newSegment(id, order, content)))
    return text
  })
}

export interface StartOptions {
  /** The moment's prompt when no intention was written (an i18n string: "bring your request to God"). */
  fallbackPrompt: string
  /** Needed for a novena: its words, and the title of a day in the player. */
  novena?: { file: NovenaFile; titleOf: (day: number) => string }
}

/** Prepares today's words and starts the run that prays them. */
export async function startExperimentDay(id: string, options: StartOptions, now = Date.now()): Promise<SessionRun> {
  const { app } = await readSettings()
  const row = await db.experiments.get(id)
  if (!row) throw new ExperimentError('notFound')
  const today = dayKeyFor(now, app.dayStartHour)
  if (experimentStanding(row, today).state !== 'active') throw new ExperimentError('ended')

  let items: TemplateItem[]
  if (row.prayer.kind === 'text') {
    const text = await db.texts.get(row.prayer.textId)
    if (!text) throw new ExperimentError('noPrayer')
    items = [{ textId: text.id, repeat: 1 }]
    const sentences = (await getActiveSegments(text.id)).map((segment) => segment.content)
    if (needsRequestStep(row.prayer, sentences)) {
      const request = await writeHidden(requestTextId(id), row.lang, row.title, [requestSentence(row.intention, options.fallbackPrompt)], now)
      items.push({ textId: request.id, repeat: 1 })
    }
  } else {
    if (!options.novena) throw new ExperimentError('noPrayer')
    const { file, titleOf } = options.novena
    const day = novenaDayOf(row, novenaDays(file), today)
    const text = await writeHidden(experimentNovenaTextId(id, textIndexOf(file, day)), row.lang, titleOf(day), daySentences(file, day, app.grammaticalForm), now)
    items = [{ textId: text.id, repeat: 1 }]
  }
  return startRun({ kind: 'experiment', experimentId: id, title: row.title, items }, now)
}

/** Counts today. Call inside the transaction that ends the run; says whether it counted now and whether it was the last day. */
export async function countExperimentDay(id: string, today: DayKey, now: number): Promise<{ id: string; counted: boolean; finished: boolean } | undefined> {
  const row = await db.experiments.get(id)
  if (!row) return undefined
  const next = withDayPrayed(row, today, now)
  if (next === row) return { id, counted: false, finished: false }
  await db.experiments.put(next)
  return { id, counted: true, finished: experimentStanding(next, today).left === 0 }
}

async function change(id: string, update: (row: ExperimentRow, today: DayKey) => ExperimentRow): Promise<void> {
  const { app } = await readSettings()
  await db.transaction('rw', db.experiments, async () => {
    const row = await db.experiments.get(id)
    if (!row) return
    const next = update(row, dayKeyFor(Date.now(), app.dayStartHour))
    if (next !== row) await db.experiments.put(next)
  })
}

export async function saveExperimentNote(id: string, day: DayKey, text: string, now = Date.now()): Promise<void> {
  const { app } = await readSettings()
  const today = dayKeyFor(now, app.dayStartHour)
  await change(id, (row) => withNote(row, day, text, today, now))
}

export const updateIntention = (id: string, intention: string, now = Date.now()): Promise<void> =>
  change(id, (row) => ({ ...row, intention: cleanIntention(intention), updatedAt: now }))

/** Ends an experiment early: what was prayed and written stays. */
export async function stopExperiment(id: string, now = Date.now()): Promise<void> {
  const { app } = await readSettings()
  const today = dayKeyFor(now, app.dayStartHour)
  await change(id, (row) => (experimentStanding(row, today).state === 'active' ? { ...row, stoppedDay: today, updatedAt: now } : row))
}

/** Removes an experiment, its notes and its hidden texts; the prayer itself and what was said stay. */
export async function deleteExperiment(id: string): Promise<void> {
  await db.transaction('rw', [db.experiments, db.texts, db.segments], async () => {
    const textIds = await db.texts.where('id').startsWith(hiddenPrefix(id)).primaryKeys()
    await db.segments.where('textId').anyOf(textIds).delete()
    await db.texts.bulkDelete(textIds)
    await db.experiments.delete(id)
  })
}
```

Check before running: `newId` — import it from wherever `src/services/sessions.ts` imports it; `getActiveSegments`, `newSegment`, `replaceSegments` are exported by `src/services/texts.ts` (the first is used by tests, the other two by `novenas.ts`); `writeHidden`'s transaction tables are the ones `writeNovenaDay` uses, because `replaceSegments` needs them.

- [ ] **Step 3: Run**

Run: `npm run test -- --run src/services/experiments.test.ts`
Expected: PASS (9 tests).

- [ ] **Step 4: Commit**

```bash
git add src/services/experiments.ts src/services/experiments.test.ts
git commit -m "feat(experiment): create, start a day, keep notes, stop and delete"
```

---

### Task 7: The day is counted when the run ends

**Files:**
- Modify: `src/services/practice.ts`
- Test: `src/services/experiments.test.ts`

- [ ] **Step 1: Failing test** — append inside `describe('experiments', …)`. Look at `src/services/novenas.test.ts` for how a run is gone through in a service test (it accepts every entry with `recordAttempt`/the file's helper and then calls `finishRun`); use the same helper here, named `goThrough(run)` below:

```ts
  it('counts the day once when the run is gone through, and says when it was the last', async () => {
    const text = await prayer('Have mercy on me.')
    const e = await createExperiment({ prayer: { kind: 'text', textId: text.id }, title: text.title, days: 2, intention: 'peace' }, T0)

    const first = await goThrough(await startExperimentDay(e.id, { fallbackPrompt: 'r' }, T0), T0)
    expect(first.experimentDay).toEqual({ id: e.id, counted: true, finished: false })
    const again = await goThrough(await startExperimentDay(e.id, { fallbackPrompt: 'r' }, T0 + 1000), T0 + 1000)
    expect(again.experimentDay).toEqual({ id: e.id, counted: false, finished: false })
    const last = await goThrough(await startExperimentDay(e.id, { fallbackPrompt: 'r' }, T0 + DAY), T0 + DAY)
    expect(last.experimentDay).toEqual({ id: e.id, counted: true, finished: true })
    expect((await db.experiments.get(e.id))?.prayed).toEqual(['2027-01-01', '2027-01-02'])
  })

  it('does not count a run that was left with sentences still to say', async () => {
    const text = await prayer('Have mercy on me. Wash me.')
    const e = await createExperiment({ prayer: { kind: 'text', textId: text.id }, title: text.title, days: 7, intention: '' }, T0)
    const run = await startExperimentDay(e.id, { fallbackPrompt: 'r' }, T0)
    const outcome = await finishRun(run.id, T0)
    expect(outcome.experimentDay).toBeUndefined()
    expect((await db.experiments.get(e.id))?.prayed).toEqual([])
  })
```

If `novenas.test.ts` has no reusable helper, define `goThrough` at the top of this test file: for each index of `run.plan` call the service function the player uses to accept a sentence (see how `practice.test.ts` accepts an entry), then `return finishRun(run.id, now)`.

Run → FAIL (`experimentDay` undefined).

- [ ] **Step 2: Implement** — in `src/services/practice.ts`:

```ts
import { countExperimentDay } from './experiments'
```

`TABLES` (line 103): add `db.experiments`.

```ts
const TABLES = [...new Set([db.sessionRuns, db.attempts, db.tasks, db.taskLog, db.experiments, ...PROGRESS_TABLES, ...RECITATION_TABLES])]
```

`FinishOutcome`: add

```ts
  /** Set when the run went through a day of a prayer experiment (`counted`: today counted now; `finished`: it was the last day). */
  experimentDay?: { id: string; counted: boolean; finished: boolean }
```

In `finishRun`, after `novenaDay`:

```ts
    // A day of a prayer experiment, the same way: once a calendar day (DECISIONS #188).
    const experimentDay =
      run.experimentId && accepted > 0 && run.entries.every((e) => e.status !== 'pending') ? await countExperimentDay(run.experimentId, dayKey, now) : undefined
```

and add `experimentDay,` to the returned object beside `novenaDay`.

`practice.ts` imports `experiments.ts`, which imports `sessions.ts`; `novenas.ts` already does the same, so no new cycle appears. If Vitest reports a circular import all the same, move `countExperimentDay` into `practice.ts` unchanged.

- [ ] **Step 3: Run**

Run: `npm run test -- --run src/services/experiments.test.ts src/services/practice.test.ts src/services/novenas.test.ts`
Expected: PASS.

- [ ] **Step 4: Also check** that the one-sentence request text leaves no prayer review: add to the first test of this task

```ts
    expect(await db.recitations.where('textId').equals(`experiment:${e.id}.request`).count()).toBe(0)
```

If it fails, find in `src/services/recitations.ts` the condition that decides whether a settled text gets a recitation and add `text.source !== 'experiment'` to it (moments are never reviewed, DECISIONS #181, and this text is only a moment).

- [ ] **Step 5: Commit**

```bash
git add src/services
git commit -m "feat(experiment): a day counts when its run is gone through"
```

---

### Task 8: Copy in both languages

**Files:**
- Modify: `src/i18n/en.json`, `src/i18n/pl.json`

- [ ] **Step 1: Add the block** `"experiment"` at the top level of both files (same keys; the key-set test enforces it).

`en.json`:

```json
"experiment": {
  "title": "Prayer experiments",
  "libraryTitle": "Experiments",
  "intro": "Choose one prayer, a number of days and what you ask God for. Pray it daily and note what changes.",
  "new": "New experiment",
  "begin": "Begin",
  "titleNew": "New experiment",
  "fieldPrayer": "The prayer",
  "pickPrayer": "Choose a prayer",
  "changePrayer": "Change",
  "orNovena": "Or choose a novena",
  "novenaChosen": "Novena",
  "fieldDays": "For how many days",
  "customDays": "Another length",
  "untilDate": "Until {{date}}",
  "fieldIntention": "What do you ask God for?",
  "intentionHint": "You will see it each day, when the time for your own words comes.",
  "intentionPlaceholder": "For example: peace at home",
  "fallbackPrompt": "bring your request to God",
  "ownMoment": "After the prayer comes time for your own words, up to {{time}}.",
  "hasMoment": "This prayer already holds time for your own words.",
  "amen": "It is done. Teleo. AMEN",
  "todayHeading": "Your experiments",
  "dayOf": "Day {{day}} of {{total}}",
  "prayedToday": "Day {{day}} of {{total}} prayed",
  "progress": "{{done}} of {{total}} days prayed",
  "prayToday": "Pray today",
  "prayAgain": "Pray again",
  "doneToday": "Today is prayed",
  "missed_one": "{{count}} day missed",
  "missed_other": "{{count}} days missed",
  "finished": "The experiment is over: {{done}} of {{total}} days prayed.",
  "stopped": "Ended early: {{done}} days prayed.",
  "finishedHeading": "Finished",
  "intention": "Intention",
  "editIntention": "Change the intention",
  "saveIntention": "Save",
  "journal": "Journal",
  "journalHint": "A sentence a day is enough. What changed? What did you notice?",
  "dayNumber": "Day {{day}}",
  "dayPrayed": "prayed",
  "dayMissed": "not prayed",
  "noteLabel": "Note for day {{day}}",
  "notePlaceholder": "What changed? What did you notice?",
  "noteToday": "A note for today",
  "noteSaved": "Saved",
  "grid": "The days of the experiment",
  "more": "End or delete",
  "stop": "End the experiment now",
  "stopTitle": "End this experiment?",
  "stopBody": "The days prayed and your notes stay. You will not be able to go on with it.",
  "delete": "Delete the experiment",
  "deleteTitle": "Delete this experiment?",
  "deleteBody": "Its days and all your notes will be deleted. The prayer itself stays in the library.",
  "notFound": "There is no such experiment",
  "backToList": "All experiments",
  "prayerGone": "The prayer of this experiment is no longer on this device. Your notes are still here.",
  "loadError": "The novena could not be loaded. Connect to the internet and try again.",
  "startError": "The prayer could not be started.",
  "tile": "Experiment",
  "withNovena": "Begin an experiment with this novena",
  "toExperiment": "To the experiment",
  "summaryDay": "Experiment: day {{day}} of {{total}}"
}
```

`pl.json` (no gendered forms):

```json
"experiment": {
  "title": "Eksperymenty modlitewne",
  "libraryTitle": "Eksperymenty",
  "intro": "Wybierz jedną modlitwę, liczbę dni i to, o co prosisz Boga. Módl się codziennie i zapisuj, co się zmienia.",
  "new": "Nowy eksperyment",
  "begin": "Zacznij",
  "titleNew": "Nowy eksperyment",
  "fieldPrayer": "Modlitwa",
  "pickPrayer": "Wybierz modlitwę",
  "changePrayer": "Zmień",
  "orNovena": "Albo wybierz nowennę",
  "novenaChosen": "Nowenna",
  "fieldDays": "Na ile dni",
  "customDays": "Inna długość",
  "untilDate": "Do {{date}}",
  "fieldIntention": "O co prosisz Boga?",
  "intentionHint": "Zobaczysz to każdego dnia, gdy przyjdzie czas na własne słowa.",
  "intentionPlaceholder": "Na przykład: pokój w domu",
  "fallbackPrompt": "przedstaw Bogu swoją prośbę",
  "ownMoment": "Po modlitwie przychodzi czas na własne słowa, najwyżej {{time}}.",
  "hasMoment": "Ta modlitwa ma już czas na własne słowa.",
  "amen": "Wykonało się. Teleo. AMEN",
  "todayHeading": "Twoje eksperymenty",
  "dayOf": "Dzień {{day}} z {{total}}",
  "prayedToday": "Dzień {{day}} z {{total}} odmówiony",
  "progress": "Odmówione dni: {{done}} z {{total}}",
  "prayToday": "Módl się dziś",
  "prayAgain": "Módl się jeszcze raz",
  "doneToday": "Dzisiejszy dzień odmówiony",
  "missed_one": "{{count}} dzień opuszczony",
  "missed_few": "{{count}} dni opuszczone",
  "missed_many": "{{count}} dni opuszczonych",
  "missed_other": "{{count}} dnia opuszczonego",
  "finished": "Eksperyment dobiegł końca. Odmówione dni: {{done}} z {{total}}.",
  "stopped": "Zakończony wcześniej. Odmówione dni: {{done}}.",
  "finishedHeading": "Zakończone",
  "intention": "Intencja",
  "editIntention": "Zmień intencję",
  "saveIntention": "Zapisz",
  "journal": "Dziennik",
  "journalHint": "Wystarczy zdanie dziennie. Co się zmieniło? Co widać?",
  "dayNumber": "Dzień {{day}}",
  "dayPrayed": "odmówiony",
  "dayMissed": "bez modlitwy",
  "noteLabel": "Notatka na dzień {{day}}",
  "notePlaceholder": "Co się zmieniło? Co widać?",
  "noteToday": "Notatka na dziś",
  "noteSaved": "Zapisano",
  "grid": "Dni eksperymentu",
  "more": "Zakończ albo usuń",
  "stop": "Zakończ eksperyment teraz",
  "stopTitle": "Zakończyć ten eksperyment?",
  "stopBody": "Odmówione dni i notatki zostaną. Nie da się go potem kontynuować.",
  "delete": "Usuń eksperyment",
  "deleteTitle": "Usunąć ten eksperyment?",
  "deleteBody": "Jego dni i wszystkie notatki zostaną usunięte. Sama modlitwa zostaje w bibliotece.",
  "notFound": "Nie ma takiego eksperymentu",
  "backToList": "Wszystkie eksperymenty",
  "prayerGone": "Modlitwy tego eksperymentu nie ma już na tym urządzeniu. Notatki nadal tu są.",
  "loadError": "Nie udało się wczytać nowenny. Połącz się z internetem i spróbuj ponownie.",
  "startError": "Nie udało się rozpocząć modlitwy.",
  "tile": "Eksperyment",
  "withNovena": "Zacznij eksperyment z tą nowenną",
  "toExperiment": "Do eksperymentu",
  "summaryDay": "Eksperyment: dzień {{day}} z {{total}}"
}
```

The key-set test compares keys after plural suffixes are handled the way the existing `counts.*` keys are; look at how another plural key (`missed`-like, e.g. `counts.days`) is written in both files and match it exactly. If the test demands literally identical keys, add `missed_few`/`missed_many` to `en.json` with the `_other` text, as the existing plural keys do.

- [ ] **Step 2: Run**

Run: `npm run test -- --run src/i18n`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/i18n
git commit -m "feat(experiment): copy in Polish and English"
```

---

### Task 9: The closing button in the player

**Files:**
- Modify: `src/screens/SessionPlayer/index.tsx` (lines ~142 and ~696)

- [ ] **Step 1: Implement** — below the `ownWords` constant (line 142):

```ts
  // The moment an experiment adds is the day's last act: its button closes the prayer (DECISIONS #188).
  const closingMoment = ownWords !== null && !!run.experimentId && index === run.plan.length - 1
```

and at the button (line ~696):

```tsx
              {t(closingMoment ? 'experiment.amen' : 'ownWords.finish')}
```

Use the names the file already has for the run and the current index (`run`, `index` at lines 623–627).

A novena prayed inside an experiment ends with a spoken sentence, not a moment, so it keeps *I have finished* on its moments — which is what the spec asks.

- [ ] **Step 2: Run**

Run: `npm run typecheck && npm run lint`
Expected: clean. The behaviour is covered by the e2e test in Task 13.

- [ ] **Step 3: Commit**

```bash
git add src/screens/SessionPlayer/index.tsx
git commit -m "feat(experiment): the closing moment ends with \"It is done. Teleo. AMEN\""
```

---

### Task 10: Hook, day grid and note field

**Files:**
- Create: `src/screens/Experiments/useExperiments.ts`, `src/screens/Experiments/DayGrid.tsx`, `src/screens/Experiments/DayNote.tsx`

- [ ] **Step 1: Hook**

```ts
// src/screens/Experiments/useExperiments.ts
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/schema'
import type { ExperimentRow } from '@/db/types'
import type { Lang } from '@/domain/types'

/** The experiments of this language, newest first (one language at a time, DECISIONS #92). */
export const useExperiments = (lang: Lang): ExperimentRow[] | undefined =>
  useLiveQuery(async () => (await db.experiments.toArray()).filter((row) => row.lang === lang).sort((a, b) => b.createdAt - a.createdAt), [lang])

export const useExperiment = (id: string): ExperimentRow | null | undefined =>
  useLiveQuery(async () => (await db.experiments.get(id)) ?? null, [id])
```

`useToday` is reused from `@/screens/Novenas/useNovenas`.

- [ ] **Step 2: Day grid**

```tsx
// src/screens/Experiments/DayGrid.tsx
import { useTranslation } from 'react-i18next'
import type { DayMark } from '@/domain/experiment/rules'
import { cn } from '@/lib/cn'

const MARK: Record<DayMark, string> = {
  prayed: 'bg-gold text-on-gold border-transparent',
  missed: 'border-line-strong bg-sunk text-ink-faint',
  today: 'border-primary text-primary ring-2 ring-primary/30',
  ahead: 'border-line text-ink-faint',
}

/** Every day of the period as a small numbered cell: prayed, missed, today, ahead. */
export function DayGrid({ marks, className }: { marks: DayMark[]; className?: string }) {
  const { t } = useTranslation()
  return (
    <ol aria-label={t('experiment.grid')} data-testid="experiment-grid" className={cn('grid grid-cols-[repeat(auto-fill,minmax(2rem,1fr))] gap-1.5', className)}>
      {marks.map((mark, index) => (
        <li
          key={index}
          data-mark={mark}
          aria-label={`${t('experiment.dayNumber', { day: index + 1 })}${mark === 'prayed' ? `, ${t('experiment.dayPrayed')}` : mark === 'missed' ? `, ${t('experiment.dayMissed')}` : ''}`}
          className={cn('tabular flex aspect-square items-center justify-center rounded-lg border text-xs font-semibold', MARK[mark])}
        >
          <span aria-hidden>{index + 1}</span>
        </li>
      ))}
    </ol>
  )
}
```

Before keeping the colour classes, open `src/index.css` and check that `bg-gold`, `text-on-gold`, `border-line-strong`, `bg-sunk`, `text-ink-faint`, `border-primary` exist as tokens; where one does not, use the token the novena `ProgressBar tone="gold"` and `card` styles use for the same role. Never introduce a colour that is not a token.

- [ ] **Step 3: Note field**

```tsx
// src/screens/Experiments/DayNote.tsx
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NOTE_MAX } from '@/domain/experiment/rules'
import type { DayKey } from '@/domain/types'
import { saveExperimentNote } from '@/services/experiments'
import { protectionChanged } from '@/services/protection'

const SAVE_AFTER_MS = 600

/** One day's note: saved by itself shortly after the last keystroke, and when the field is left. */
export function DayNote({ experimentId, day, number, initial, label }: { experimentId: string; day: DayKey; number: number; initial: string; label?: string }) {
  const { t } = useTranslation()
  const [value, setValue] = useState(initial)
  const [saved, setSaved] = useState(false)
  const pending = useRef<number | undefined>(undefined)
  const latest = useRef(initial)

  const save = async () => {
    window.clearTimeout(pending.current)
    pending.current = undefined
    await saveExperimentNote(experimentId, day, latest.current)
    protectionChanged()
    setSaved(true)
  }
  // A note typed just before leaving the screen is not lost.
  useEffect(
    () => () => {
      if (pending.current !== undefined) {
        window.clearTimeout(pending.current)
        void saveExperimentNote(experimentId, day, latest.current)
      }
    },
    [experimentId, day],
  )

  return (
    <label className="block">
      <span className={label ? 'mb-2 block font-medium' : 'sr-only'}>{label ?? t('experiment.noteLabel', { day: number })}</span>
      <textarea
        data-testid={`experiment-note-${number}`}
        value={value}
        maxLength={NOTE_MAX}
        rows={3}
        placeholder={t('experiment.notePlaceholder')}
        onChange={(event) => {
          latest.current = event.target.value
          setValue(event.target.value)
          setSaved(false)
          window.clearTimeout(pending.current)
          pending.current = window.setTimeout(() => void save(), SAVE_AFTER_MS)
        }}
        onBlur={() => pending.current !== undefined && void save()}
        className="w-full rounded-2xl border border-line-strong bg-surface px-4 py-3 text-base leading-snug"
      />
      <span aria-live="polite" className="mt-1 block h-5 text-xs text-ink-faint">
        {saved ? t('experiment.noteSaved') : ''}
      </span>
    </label>
  )
}
```

Check `protectionChanged`'s real module (`grep -rn "export.*protectionChanged" src`) and import it from there; take the textarea's classes from the body field of `src/screens/TextEditor` so the two look alike.

- [ ] **Step 4: Run**

Run: `npm run typecheck && npm run lint`
Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add src/screens/Experiments
git commit -m "feat(experiment): day grid and a note that saves itself"
```

---

### Task 11: The experiment's page and the list

**Files:**
- Create: `src/screens/Experiments/Experiment.tsx`, `src/screens/Experiments/index.tsx`, `src/screens/Experiments/ExperimentRowLink.tsx`
- Modify: `src/app/router.tsx`, `src/app/tabs.ts`, `src/app/tabs.test.ts`

- [ ] **Step 1: Row link** (used by the list and by Today)

```tsx
// src/screens/Experiments/ExperimentRowLink.tsx
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Icon } from '@/components/icons/Icon'
import { IconHalo } from '@/components/ui/IconHalo'
import { ProgressBar } from '@/components/ui/Progress'
import type { ExperimentRow } from '@/db/types'
import { experimentStanding } from '@/domain/experiment/rules'
import type { DayKey } from '@/domain/types'

/** An experiment as a card that opens it: where it stands today. */
export function ExperimentRowLink({ row, today }: { row: ExperimentRow; today: DayKey }) {
  const { t } = useTranslation()
  const standing = experimentStanding(row, today)
  const detail =
    standing.state === 'finished'
      ? t('experiment.finished', { done: standing.prayed, total: row.days })
      : standing.state === 'stopped'
        ? t('experiment.stopped', { done: standing.prayed })
        : standing.prayedToday
          ? t('experiment.prayedToday', { day: standing.day, total: row.days })
          : t('experiment.dayOf', { day: standing.day, total: row.days })
  return (
    <Link to={`/experiments/${row.id}`} className="card card-lift flex min-h-14 items-center gap-4 p-4">
      <IconHalo icon={standing.prayedToday ? 'check' : 'hourglass'} size={44} iconSize={22} />
      <span className="min-w-0 flex-1">
        <span className="block font-serif text-lg leading-snug font-semibold">{row.title}</span>
        {row.intention && <span className="line-clamp-1 text-sm text-ink">{row.intention}</span>}
        <span className="line-clamp-2 text-sm text-ink-soft">{detail}</span>
        <ProgressBar className="mt-2 h-1.5" tone="gold" value={standing.prayed} max={row.days} label={t('experiment.progress', { done: standing.prayed, total: row.days })} />
      </span>
      <Icon name="caret-right" size={20} className="shrink-0 text-ink-faint" />
    </Link>
  )
}
```

`hourglass` is already in `scripts/generate-phosphor-icons.mjs` (line 26); if `<Icon name="hourglass">` does not typecheck, run `npm run icons:phosphor`.

- [ ] **Step 2: List**

```tsx
// src/screens/Experiments/index.tsx
import { useTranslation } from 'react-i18next'
import { ButtonLink } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/PageHeader'
import { experimentStanding } from '@/domain/experiment/rules'
import { useToday } from '@/screens/Novenas/useNovenas'
import { useAppSettings } from '@/stores/settings'
import { ExperimentRowLink } from './ExperimentRowLink'
import { useExperiments } from './useExperiments'

/** Prayer experiments (DECISIONS #188): those under way, then the finished ones. */
export default function Experiments() {
  const { t } = useTranslation()
  const { uiLang } = useAppSettings()
  const today = useToday()
  const rows = useExperiments(uiLang)
  if (!rows) return null
  const active = rows.filter((row) => experimentStanding(row, today).state === 'active')
  const over = rows.filter((row) => experimentStanding(row, today).state !== 'active')

  return (
    <>
      <PageHeader
        backTo="/library"
        title={t('experiment.title')}
        action={
          rows.length > 0 ? (
            <ButtonLink to="/experiments/new" variant="secondary" size="sm" icon="plus">
              {t('experiment.new')}
            </ButtonLink>
          ) : undefined
        }
      />
      <p className="mt-2 max-w-prose text-ink-soft">{t('experiment.intro')}</p>

      {rows.length === 0 && (
        <ButtonLink to="/experiments/new" size="hero" block icon="plus" className="mt-6">
          {t('experiment.new')}
        </ButtonLink>
      )}
      {active.length > 0 && (
        <ul className="mt-6 space-y-3">
          {active.map((row) => (
            <li key={row.id}>
              <ExperimentRowLink row={row} today={today} />
            </li>
          ))}
        </ul>
      )}
      {over.length > 0 && (
        <section className="mt-8" aria-labelledby="experiments-over">
          <h2 id="experiments-over" className="mb-3 text-2xl font-semibold">
            {t('experiment.finishedHeading')}
          </h2>
          <ul className="space-y-3">
            {over.map((row) => (
              <li key={row.id}>
                <ExperimentRowLink row={row} today={today} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
```

Check `PageHeader`'s prop for a header button (`src/components/ui/PageHeader.tsx`; see how `src/screens/Tasks/index.tsx` passes its *New task* button) and `ButtonLink`'s props (`src/components/ui/Button.tsx`) and use their real names.

- [ ] **Step 3: The experiment's page**

```tsx
// src/screens/Experiments/Experiment.tsx
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { Icon } from '@/components/icons/Icon'
import { ArchFrame } from '@/components/ui/ArchFrame'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { PageHeader } from '@/components/ui/PageHeader'
import { db } from '@/db/schema'
import { dayGrid, experimentStanding, INTENTION_MAX, journal } from '@/domain/experiment/rules'
import { novenaDayTitle, useToday } from '@/screens/Novenas/useNovenas'
import { deleteExperiment, startExperimentDay, stopExperiment, updateIntention } from '@/services/experiments'
import { loadNovena } from '@/services/novenas'
import { protectionChanged } from '@/services/protection'
import { toast } from '@/stores/ui'
import { DayGrid } from './DayGrid'
import { DayNote } from './DayNote'
import { useExperiment } from './useExperiments'

/** One experiment (DECISIONS #188): the intention, the days, today's prayer and the journal. */
export default function Experiment() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { experimentId = '' } = useParams()
  const today = useToday()
  const row = useExperiment(experimentId)
  const textId = row?.prayer.kind === 'text' ? row.prayer.textId : undefined
  const prayerThere = useLiveQuery(async () => (textId ? !!(await db.texts.get(textId)) : true), [textId])
  const [starting, setStarting] = useState(false)
  const [asking, setAsking] = useState<'stop' | 'delete' | null>(null)
  const [editing, setEditing] = useState(false)
  const [intention, setIntention] = useState('')

  if (row === undefined || prayerThere === undefined) return null
  if (row === null) {
    return (
      <>
        <PageHeader backTo="/experiments" title={t('experiment.notFound')} />
        <Link to="/experiments" className="font-semibold text-primary underline-offset-4 hover:underline">
          {t('experiment.backToList')}
        </Link>
      </>
    )
  }

  const standing = experimentStanding(row, today)
  const active = standing.state === 'active'

  const pray = async () => {
    setStarting(true)
    try {
      const novena =
        row.prayer.kind === 'novena'
          ? { file: await loadNovena(row.lang, row.prayer.novenaId), titleOf: (day: number) => novenaDayTitle(t, row.title, day) }
          : undefined
      const run = await startExperimentDay(row.id, { fallbackPrompt: t('experiment.fallbackPrompt'), novena })
      navigate(`/play/${run.id}`)
    } catch {
      toast({ kind: 'error', title: t(row.prayer.kind === 'novena' ? 'experiment.loadError' : 'experiment.startError') })
      setStarting(false)
    }
  }

  return (
    <>
      <PageHeader backTo="/experiments" rubric={t('experiment.dayOf', { day: standing.day, total: row.days })} title={row.title} />

      <ArchFrame glow className="mt-6 px-5 pt-8 pb-6 text-center">
        <p className="rubric">{t('experiment.intention')}</p>
        {editing ? (
          <form
            className="mt-2 flex flex-col gap-3"
            onSubmit={async (event) => {
              event.preventDefault()
              await updateIntention(row.id, intention)
              protectionChanged()
              setEditing(false)
            }}
          >
            <input
              autoFocus
              value={intention}
              maxLength={INTENTION_MAX}
              onChange={(event) => setIntention(event.target.value)}
              aria-label={t('experiment.fieldIntention')}
              className="h-12 rounded-full border border-line-strong bg-surface px-4 text-center"
            />
            <Button type="submit" variant="secondary">
              {t('experiment.saveIntention')}
            </Button>
          </form>
        ) : (
          <>
            {row.intention && <p className="mt-2 font-serif text-2xl font-semibold">{row.intention}</p>}
            <Button
              variant="ghost"
              size="sm"
              className="mt-1"
              onClick={() => {
                setIntention(row.intention)
                setEditing(true)
              }}
            >
              {t('experiment.editIntention')}
            </Button>
          </>
        )}

        <DayGrid marks={dayGrid(row, today)} className="mt-5" />
        <p className="mt-3 text-sm text-ink-soft">
          {t('experiment.progress', { done: standing.prayed, total: row.days })}
          {standing.missed > 0 && ` · ${t('experiment.missed', { count: standing.missed })}`}
        </p>
        {standing.state === 'finished' && <p className="mt-3 font-semibold text-ok">{t('experiment.finished', { done: standing.prayed, total: row.days })}</p>}
        {standing.state === 'stopped' && <p className="mt-3 font-semibold text-ink-soft">{t('experiment.stopped', { done: standing.prayed })}</p>}
        {active && standing.prayedToday && (
          <p className="mt-3 flex items-center justify-center gap-1.5 font-semibold text-ok">
            <Icon name="check-circle" size={18} />
            {t('experiment.doneToday')}
          </p>
        )}
        {!prayerThere && <p className="mt-4 rounded-2xl bg-sunk px-4 py-3 text-sm text-ink-soft">{t('experiment.prayerGone')}</p>}
        {active && prayerThere && (
          <Button
            size="hero"
            block
            icon="play"
            iconFill
            variant={standing.prayedToday ? 'secondary' : 'primary'}
            className="mt-5"
            disabled={starting}
            onClick={() => void pray()}
          >
            {standing.prayedToday ? t('experiment.prayAgain') : t('experiment.prayToday')}
          </Button>
        )}
      </ArchFrame>

      <section className="mt-8" aria-labelledby="experiment-journal">
        <h2 id="experiment-journal" className="text-2xl font-semibold">
          {t('experiment.journal')}
        </h2>
        <p className="mt-1 mb-4 text-sm text-ink-soft">{t('experiment.journalHint')}</p>
        <ol className="space-y-4">
          {journal(row, today).map((entry) => (
            <li key={entry.day} className="card p-4">
              <p className="mb-2 flex items-center gap-2 font-semibold">
                <Icon name={entry.prayed ? 'check-circle' : 'circle'} size={18} className={entry.prayed ? 'text-ok' : 'text-ink-faint'} />
                {t('experiment.dayNumber', { day: entry.number })}
                <span className="text-sm font-normal text-ink-soft">· {entry.prayed ? t('experiment.dayPrayed') : t('experiment.dayMissed')}</span>
              </p>
              <DayNote key={entry.day} experimentId={row.id} day={entry.day} number={entry.number} initial={entry.note} />
            </li>
          ))}
        </ol>
      </section>

      <details className="card mt-8 px-4">
        <summary className="flex min-h-12 cursor-pointer items-center font-semibold text-primary">{t('experiment.more')}</summary>
        <div className="flex flex-col items-start gap-2 pb-4">
          {active && (
            <Button variant="ghost" onClick={() => setAsking('stop')}>
              {t('experiment.stop')}
            </Button>
          )}
          <Button variant="ghost" onClick={() => setAsking('delete')}>
            {t('experiment.delete')}
          </Button>
        </div>
      </details>

      <Dialog
        open={asking !== null}
        onClose={() => setAsking(null)}
        title={t(asking === 'delete' ? 'experiment.deleteTitle' : 'experiment.stopTitle')}
        description={t(asking === 'delete' ? 'experiment.deleteBody' : 'experiment.stopBody')}
        actions={
          <>
            <Button variant="ghost" onClick={() => setAsking(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              onClick={async () => {
                if (asking === 'delete') {
                  await deleteExperiment(row.id)
                  navigate('/experiments', { replace: true })
                } else {
                  await stopExperiment(row.id)
                }
                protectionChanged()
                setAsking(null)
              }}
            >
              {t(asking === 'delete' ? 'experiment.delete' : 'experiment.stop')}
            </Button>
          </>
        }
      />
    </>
  )
}
```

Things to check against the real components while typing this in: `Button`'s `variant` names (`primary` may be the default and unnamed — then pass `variant={standing.prayedToday ? 'secondary' : undefined}`); the icon name `circle` (if absent, use no icon for an unprayed day rather than adding one); `DayNote` receives its `initial` once — the `key={entry.day}` keeps a field from being reset while the live query reloads after each save.

- [ ] **Step 4: Routes and tab** — `src/app/router.tsx`, after the novena routes (lines 48–49):

```tsx
          { path: 'experiments', ...screen(() => import('@/screens/Experiments')) },
          { path: 'experiments/new', handle: FORM, ...screen(() => import('@/screens/Experiments/New')) },
          { path: 'experiments/:experimentId', ...screen(() => import('@/screens/Experiments/Experiment')) },
```

(The `New` screen arrives in Task 12; add its route line there if this task is committed alone.)

`src/app/tabs.ts` line 9:

```ts
  // The Bible, the course, the novenas and the experiments are opened from the library (and from Today): they light the library tab.
  { to: '/library', key: 'library', icon: 'gospel', also: ['/bible', '/course', '/novenas', '/experiments'] },
```

Add to `src/app/tabs.test.ts`, beside the novena case, an expectation that `/experiments` and `/experiments/abc` light the `library` tab (copy the novena assertion and change the path).

- [ ] **Step 5: Run**

Run: `npm run typecheck && npm run lint && npm run test -- --run src/app`
Expected: clean, PASS.

- [ ] **Step 6: Commit**

```bash
git add src/screens/Experiments src/app
git commit -m "feat(experiment): the list and an experiment's page with its journal"
```

---

### Task 12: The form, and the ways in

**Files:**
- Create: `src/screens/Experiments/New.tsx`, `src/screens/Experiments/ExperimentCard.tsx`
- Modify: `src/app/router.tsx` (if not done), `src/screens/Today/index.tsx:259`, `src/screens/TextDetail/index.tsx:150-164`, `src/screens/Novenas/Novena.tsx`, `src/screens/Library/index.tsx:313-317`, `src/screens/SessionSummary/index.tsx`

- [ ] **Step 1: The form**

```tsx
// src/screens/Experiments/New.tsx
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { TextTypeIcon } from '@/components/TextTypeIcon'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Chip } from '@/components/ui/Chip'
import { PageHeader } from '@/components/ui/PageHeader'
import { Stepper } from '@/components/ui/Stepper'
import { db } from '@/db/schema'
import type { TextItem } from '@/db/types'
import { clampDays, EXPERIMENT_DAYS, INTENTION_MAX, needsRequestStep, presetsFor } from '@/domain/experiment/rules'
import type { NovenaEntry } from '@/domain/novena/types'
import { clockLabel } from '@/domain/session/ownWordsTimer'
import { isListedText } from '@/domain/text/visibility'
import { addDays, dayKeyFor, dayKeyToLocalDate } from '@/domain/time/dayKey'
import { useNovenaIndex } from '@/screens/Novenas/useNovenas'
import { TextPicker } from '@/screens/SessionBuilder/TextPicker'
import { createExperiment } from '@/services/experiments'
import { protectionChanged } from '@/services/protection'
import { useAppSettings } from '@/stores/settings'

/** New experiment (`/experiments/new?text=<id>` or `?novena=<id>`): the prayer, the number of days, the intention. */
export default function NewExperiment() {
  const [params] = useSearchParams()
  const { uiLang } = useAppSettings()
  const novenaId = params.get('novena')
  const { data: novenas } = useNovenaIndex(uiLang, novenaId !== null)
  const data = useLiveQuery(async () => {
    const [texts, segments] = await Promise.all([db.texts.toArray(), db.segments.toArray()])
    const sentences = new Map<string, string[]>()
    for (const segment of segments) if (!segment.archived) sentences.set(segment.textId, [...(sentences.get(segment.textId) ?? []), segment.content])
    return { texts: texts.filter((text) => isListedText(text, uiLang) && !text.archived), sentences }
  }, [uiLang])

  if (data === undefined || (novenaId !== null && novenas === undefined)) return null
  const novena = novenaId !== null ? (novenas?.find(({ id }) => id === novenaId) ?? null) : null
  return <Form key={novena?.id ?? 'text'} texts={data.texts} sentences={data.sentences} novena={novena} initialTextId={params.get('text')} />
}

function Form({ texts, sentences, novena, initialTextId }: { texts: TextItem[]; sentences: Map<string, string[]>; novena: NovenaEntry | null; initialTextId: string | null }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { dayStartHour, ownWordsMax } = useAppSettings()
  const presets = presetsFor(novena?.days)
  const [textId, setTextId] = useState(initialTextId)
  const [days, setDays] = useState(presets.includes(30) ? 30 : (presets[0] ?? 30))
  const [intention, setIntention] = useState('')
  const [picking, setPicking] = useState(false)
  const [saving, setSaving] = useState(false)

  const text = !novena && textId ? texts.find((item) => item.id === textId) : undefined
  const ready = !!novena || !!text
  const [today] = useState(() => dayKeyFor(Date.now(), dayStartHour))
  const until = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long' }).format(dayKeyToLocalDate(addDays(today, days - 1)))
  const segmentCounts = new Map([...sentences].map(([id, list]) => [id, list.length]))

  const begin = async () => {
    if (!ready) return
    setSaving(true)
    try {
      const row = await createExperiment({
        prayer: novena ? { kind: 'novena', novenaId: novena.id } : { kind: 'text', textId: text!.id },
        title: novena ? novena.title : text!.title,
        days,
        intention,
      })
      protectionChanged()
      navigate(`/experiments/${row.id}`, { replace: true })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader backTo="/experiments" rubric={t('experiment.titleNew')} title={novena?.title ?? text?.title ?? t('experiment.titleNew')} />
      <form
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault()
          void begin()
        }}
      >
        <Card>
          <p className="mb-2 font-medium">{t('experiment.fieldPrayer')}</p>
          {novena ? (
            <p className="font-serif text-lg font-semibold">
              <span className="mr-2 text-sm font-sans font-medium text-ink-soft">{t('experiment.novenaChosen')}</span>
              {novena.title}
            </p>
          ) : text ? (
            <div className="flex items-center gap-3">
              <TextTypeIcon type={text.type} size={22} className="text-gold-ink" />
              <span className="min-w-0 flex-1 truncate font-serif text-lg font-semibold">{text.title}</span>
              <Button size="sm" variant="secondary" onClick={() => setPicking(true)}>
                {t('experiment.changePrayer')}
              </Button>
            </div>
          ) : (
            <Button variant="secondary" onClick={() => setPicking(true)} icon="plus">
              {t('experiment.pickPrayer')}
            </Button>
          )}
          {text && (
            <p className="mt-3 text-sm text-ink-soft">
              {needsRequestStep({ kind: 'text', textId: text.id }, sentences.get(text.id) ?? []) ? t('experiment.ownMoment', { time: clockLabel(ownWordsMax) }) : t('experiment.hasMoment')}
            </p>
          )}
          {!novena && (
            <Link to="/novenas" className="mt-3 inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline">
              {t('experiment.orNovena')}
            </Link>
          )}
        </Card>

        <Card>
          <p className="mb-3 font-medium">{t('experiment.fieldDays')}</p>
          <div className="flex flex-wrap gap-2">
            {presets.map((preset) => (
              <Chip key={preset} selected={days === preset} onClick={() => setDays(preset)}>
                {t('counts.days', { count: preset })}
              </Chip>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-ink-soft">{t('experiment.customDays')}</span>
            <Stepper label={t('experiment.customDays')} value={days} min={EXPERIMENT_DAYS.min} max={EXPERIMENT_DAYS.max} onChange={(value) => setDays(clampDays(value))} format={(value) => t('counts.days', { count: value })} />
          </div>
          <p className="mt-3 text-sm text-ink-soft">{t('experiment.untilDate', { date: until })}</p>
        </Card>

        <Card>
          <label className="block">
            <span className="mb-1 block font-medium">{t('experiment.fieldIntention')}</span>
            <span className="mb-3 block text-sm text-ink-soft">{t('experiment.intentionHint')}</span>
            <input
              value={intention}
              maxLength={INTENTION_MAX}
              onChange={(event) => setIntention(event.target.value)}
              placeholder={t('experiment.intentionPlaceholder')}
              className="h-12 w-full rounded-full border border-line-strong bg-surface px-4"
            />
          </label>
        </Card>

        <Button type="submit" size="hero" block disabled={!ready || saving}>
          {t('experiment.begin')}
        </Button>
      </form>

      <TextPicker open={picking} onClose={() => setPicking(false)} texts={texts} segmentCounts={segmentCounts} onPick={(id) => { setTextId(id); setPicking(false) }} />
    </>
  )
}
```

Take `TextPicker`'s and `Chip`'s exact props from the bottom of `src/screens/Tasks/TaskEditor.tsx` (lines 140–175 show both in use) and match them; that file is the model for this form.

- [ ] **Step 2: Today's card**

```tsx
// src/screens/Experiments/ExperimentCard.tsx
import { useTranslation } from 'react-i18next'
import { experimentStanding } from '@/domain/experiment/rules'
import { useToday } from '@/screens/Novenas/useNovenas'
import { useAppSettings } from '@/stores/settings'
import { ExperimentRowLink } from './ExperimentRowLink'
import { useExperiments } from './useExperiments'

const SHOWN = 3

/** Today: the experiments under way, what is still to be prayed first (DECISIONS #188). Nothing while none is. */
export function ExperimentCard({ className }: { className?: string }) {
  const { t } = useTranslation()
  const { uiLang } = useAppSettings()
  const today = useToday()
  const active = (useExperiments(uiLang) ?? [])
    .map((row) => ({ row, standing: experimentStanding(row, today) }))
    .filter(({ standing }) => standing.state === 'active')
    .sort((a, b) => Number(a.standing.prayedToday) - Number(b.standing.prayedToday))
    .slice(0, SHOWN)
  if (active.length === 0) return null
  return (
    <section className={className} aria-labelledby="today-experiments">
      <h2 id="today-experiments" className="mb-3 text-2xl font-semibold">
        {t('experiment.todayHeading')}
      </h2>
      <ul className="space-y-3">
        {active.map(({ row }) => (
          <li key={row.id}>
            <ExperimentRowLink row={row} today={today} />
          </li>
        ))}
      </ul>
    </section>
  )
}
```

`src/screens/Today/index.tsx`, after line 259:

```tsx
      {/* A prayer experiment under way waits for its day (DECISIONS #188). */}
      <ExperimentCard className="mt-8" />
```

with `import { ExperimentCard } from '@/screens/Experiments/ExperimentCard'`.

- [ ] **Step 3: A prayer's page** — `src/screens/TextDetail/index.tsx` lines 150–164: one more tile after the task tile, and one more column.

```tsx
        <ActionTiles count={isShareable(text) ? 5 : 4}>
```

```tsx
          <ActionTileLink to={`/experiments/new?text=${encodedId}`} icon="hourglass" label={t('experiment.tile')} />
```

Open the page at 360 px wide (`npm run dev`, a library prayer). If five tiles clip a label, leave the row at its old count and put the link as the first entry of the *More* dialog instead (the dialog opened by `setMoreOpen(true)`), with the label `experiment.new`.

- [ ] **Step 4: A novena's page** — `src/screens/Novenas/Novena.tsx`, above the `<details>` with the day's words:

```tsx
      <div className="mt-4 text-center">
        <ButtonLink to={`/experiments/new?novena=${encodeURIComponent(entry.id)}`} variant="ghost" icon="hourglass">
          {t('experiment.withNovena')}
        </ButtonLink>
      </div>
```

(import `ButtonLink` from `@/components/ui/Button`).

- [ ] **Step 5: The library** — `src/screens/Library/index.tsx`, beside the novenas link at line 314, a link of the same classes:

```tsx
            <Link to="/experiments" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full pr-1 text-sm font-semibold text-gold-ink">
              <Icon name="hourglass" size={18} />
              {t('experiment.libraryTitle')}
            </Link>
```

Copy the icon markup from the novenas link two lines above so size and spacing match.

- [ ] **Step 6: The summary** — `src/screens/SessionSummary/index.tsx`:

Inside the live query (near line 69), read the experiment and today's note:

```ts
    // A day of an experiment leads back to it, and asks for today's note (DECISIONS #188).
    const experiment = run.experimentId ? await db.experiments.get(run.experimentId) : undefined
```

add `experiment,` to the returned object and to the destructuring at line 110. Under the header block where the novena's day is shown (line ~158):

```tsx
        {experiment && (
          <p className="mt-2 font-semibold text-gold-ink">
            {t('experiment.summaryDay', { day: experimentStanding(experiment, today).day, total: experiment.days })}
          </p>
        )}
```

Before the buttons block (above line ~323), the note:

```tsx
      {experiment && experimentStanding(experiment, today).state === 'active' && (
        <section className="card mt-6 p-4">
          <DayNote
            key={today}
            experimentId={experiment.id}
            day={today}
            number={experimentStanding(experiment, today).day}
            initial={experiment.notes[today] ?? ''}
            label={t('experiment.noteToday')}
          />
          <Link to={`/experiments/${experiment.id}`} className="mt-1 inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline">
            {t('experiment.toExperiment')}
          </Link>
        </section>
      )}
```

with imports `experimentStanding` from `@/domain/experiment/rules` and `DayNote` from `@/screens/Experiments/DayNote`. `today` is already part of the summary's data (line 110) — confirm it is a `DayKey`; if it is something else there, compute `dayKeyFor(Date.now(), app.dayStartHour)` as the query does for its own needs. An experiment's run has no `textId`, so the *Say it again* button's condition (`again`, line 324) must not offer it: check how `again` is derived and, if it is truthy for a run without `textId`, add `&& !experiment`.

The note must not reset while typing: the live query re-runs after each save and `experiment.notes[today]` changes, but `DayNote` reads `initial` only on mount, and `key={today}` keeps it mounted.

- [ ] **Step 7: Run**

Run: `npm run typecheck && npm run lint && npm run test -- --run`
Expected: clean; every unit and service test passes.

- [ ] **Step 8: Commit**

```bash
git add src/screens src/app
git commit -m "feat(experiment): the form, Today's card, and the ways in from a prayer, a novena, the library and the summary"
```

---

### Task 13: End to end

**Files:**
- Create: `e2e/experiment.spec.ts`
- Modify: `e2e/smoke.spec.ts:28`, `e2e/data.spec.ts:61`

- [ ] **Step 1: The test**

```ts
// e2e/experiment.spec.ts
import { expect, test } from '@playwright/test'
import { finishOnboarding, installFakeSpeech } from './fakeSpeech.ts'

const starts = (page: import('@playwright/test').Page) =>
  page.evaluate(() => (window as unknown as { __fakeSpeech: { started: number } }).__fakeSpeech.started)

test('an experiment: a prayer, the closing moment for the request, a note, and the day counted', async ({ page }) => {
  test.setTimeout(150_000)
  await page.clock.install()
  await installFakeSpeech(page, { live: true, wordDelayMs: 5 })
  await finishOnboarding(page)

  // An own prayer without a moment of its own.
  await page.goto('./#/library/new')
  await page.getByLabel(/^(Tytuł|Title)$/).fill('My psalm')
  await page.locator('textarea').first().fill('Have mercy on me, O God.')
  await page.getByRole('button', { name: /^(Zapisz|Save)/ }).click()

  // From the prayer's page to the form; seven days and an intention.
  await page.getByRole('link', { name: /^(Eksperyment|Experiment)$/ }).click()
  await expect(page.getByText(/czas na własne słowa, najwyżej 10:00|time for your own words, up to 10:00/)).toBeVisible()
  await page.getByRole('button', { name: /^7 (dni|days)$/ }).click()
  await page.getByLabel(/O co prosisz Boga|What do you ask God for/).fill('peace at home')
  await page.getByRole('button', { name: /^(Zacznij|Begin)$/ }).click()

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('My psalm')
  await expect(page.getByTestId('experiment-grid').locator('[data-mark="today"]')).toHaveCount(1)
  await page.getByRole('button', { name: /Módl się dziś|Pray today/ }).click()

  await expect(page.getByTestId('segment-text')).toBeVisible()
  await page.getByRole('button', { name: /^(Mów|Speak)$/ }).click()
  await page.getByRole('button', { name: /Rozumiem – dalej|I understand — continue/ }).click()

  // The closing moment: the intention on screen, the microphone off, and its own button.
  const moment = page.getByTestId('own-words')
  await expect(moment).toBeVisible({ timeout: 60_000 })
  await expect(moment).toContainText(/peace at home/i)
  const amen = page.getByRole('button', { name: /^(Wykonało się\. Teleo\. AMEN|It is done\. Teleo\. AMEN)$/ })
  await expect(amen).toBeDisabled()
  const before = await starts(page)
  await page.clock.fastForward(30_000)
  await expect(amen).toBeEnabled()
  expect(await starts(page)).toBe(before)
  await amen.click()

  // The summary asks for today's note.
  await page.waitForURL(/summary$/, { timeout: 90_000 })
  await expect(page.getByText(/Eksperyment: dzień 1 z 7|Experiment: day 1 of 7/)).toBeVisible()
  await page.getByTestId('experiment-note-1').fill('A calmer evening.')
  await page.clock.fastForward(1_000)
  await page.getByRole('link', { name: /Do eksperymentu|To the experiment/ }).click()

  // The day is counted and the note is in the journal, also after a reload.
  await expect(page.getByText(/Dzisiejszy dzień odmówiony|Today is prayed/)).toBeVisible()
  await expect(page.getByTestId('experiment-grid').locator('[data-mark="prayed"]')).toHaveCount(1)
  await page.reload()
  await expect(page.getByTestId('experiment-note-1')).toHaveValue('A calmer evening.')

  // And it waits on Today.
  await page.goto('./#/')
  await expect(page.getByRole('region', { name: /Twoje eksperymenty|Your experiments/ })).toContainText(/Dzień 1 z 7 odmówiony|Day 1 of 7 prayed/)
})
```

The button names and the flow before the moment are the ones `e2e/novena.spec.ts` uses; if the tile's accessible name or the chip's role differs in the real markup, change the locator, not the component. If the tile moved into the *More* dialog (Task 12, Step 3), open that dialog first.

- [ ] **Step 2: Smoke and backup round trip**

`e2e/smoke.spec.ts:28` — add `'experiments', 'experiments/new'` to the list of routes, after `'novenas/54-day-rosary'`.

`e2e/data.spec.ts` — after line 61:

```ts
  expect(saved.data.experiments).toEqual([])
```

and, if that spec has a round trip that creates data before exporting (look for where it makes a task or a favourite before the export), create one experiment through the UI the same way and expect `saved.data.experiments` to have length 1 and to come back after the import.

- [ ] **Step 3: Run**

Run: `npm run test:e2e -- e2e/experiment.spec.ts e2e/smoke.spec.ts e2e/data.spec.ts`
Expected: PASS. Then the whole suite: `npm run test:e2e` — expected PASS; the phone-width guard must not report `/experiments`, `/experiments/new` or a prayer's page. (The suite has one known rare flake, a lost navigation; rerun a single failure of that kind once before investigating.)

- [ ] **Step 4: Commit**

```bash
git add e2e
git commit -m "test(experiment): a day prayed end to end, with its closing moment and note"
```

---

### Task 14: Decision and brief

**Files:**
- Modify: `docs/DECISIONS.md`, `CLAUDE.md`

- [ ] **Step 1: DECISIONS** — append:

```markdown
## Prayer experiments (owner request, 2027-01-01)

188. **A prayer experiment** (`/experiments`): one prayer or one novena said every day of a fixed period — 7, 15, 30, 60, 90 or
    any 1–365 days — with an intention and one note per day, to see what changes. The period is **calendar time**: a missed
    day stays a gap and the last day does not move (unlike a novena, #182, where a missed day is forgiven). A **novena**
    repeats in rounds and its day follows the prayers said, so a missed day skips none of its words; its lengths are offered
    in whole rounds. An **ordinary prayer** is followed by one closing moment for one's own words (#181: microphone off,
    clock, the global 30 s / 10 min limits) showing the intention, unless the prayer holds a moment of its own; that closing
    moment's button reads *It is done. Teleo. AMEN* (*Wykonało się. Teleo. AMEN*, John 19:30 UBG) — only there, since
    elsewhere the prayer goes on. The run plays the **real prayer** and then a hidden one-sentence text
    (`experiment:<id>.request`, `source: 'experiment'`), so the prayer keeps its own history; a novena's day is a hidden
    text without the `novena` field, so a novena prayed on its own screen is not moved. The day counts in `finishRun`, once
    a calendar day, when every sentence was said or skipped. Any number of experiments run side by side. Table
    `experiments` (Dexie v14), in backups. Left out: a different prayer per day, achievements, reminders of its own,
    sharing, exporting the journal, changing prayer or length mid-way, hearing or transcribing the request.
```

- [ ] **Step 2: CLAUDE.md** — under *Layout & conventions*, after the Novenas bullet:

```markdown
- Prayer experiments (DECISIONS #188): pure rules `src/domain/experiment/rules.ts` (calendar period, a missed day stays a gap;
  a novena's day follows the prayers said), `src/services/experiments.ts` (hidden texts `experiment:<id>.request` /
  `experiment:<id>.novena.<n>`, `source: 'experiment'`; `startRun({ kind: 'experiment' })`; day counted in `finishRun`), table
  `experiments` (Dexie v14; notes live in the row), screens `src/screens/Experiments/` (`ExperimentCard` on Today, `DayNote` on
  the summary). The closing moment's button (*It is done. Teleo. AMEN*) is the player's only change.
```

- [ ] **Step 3: Everything once more**

Run: `npm run lint && npm run typecheck && npm run test -- --run && npm run build`
Expected: all clean.

- [ ] **Step 4: Commit**

```bash
git add docs/DECISIONS.md CLAUDE.md
git commit -m "docs: prayer experiments (DECISIONS #188)"
```

---

## Self-review (done while writing)

- **Spec coverage:** period and presets → Tasks 1, 12; calendar gaps → 1, 2, 11; novena rounds → 2, 6; request step and intention → 2, 6; microphone off and the closing button → 9, 13; notes → 2, 6, 10, 11, 12; several at once → 11, 12 (lists); table and backups → 3, 4; counting in `finishRun` → 7; missing prayer / novena offline → 11; entry points → 12; tests → every task, 13; documentation → 14.
- **Changed against the spec, on purpose:** the row keeps the prayer's `title` and a `stoppedDay` (a day key) instead of `stoppedAt`, so a stopped experiment can freeze its count; a novena is chosen from its own page (`?novena=<id>`) instead of a second picker inside the form. The spec is corrected to say so.
- **Names used across tasks:** `Experiment`/`ExperimentRow`, `experimentStanding`, `withDayPrayed`, `withNote`, `novenaDayOf`, `needsRequestStep`, `requestSentence`, `dayGrid`, `journal`, `presetsFor`, `clampDays`; service `createExperiment`, `startExperimentDay(id, { fallbackPrompt, novena? })`, `countExperimentDay`, `saveExperimentNote`, `updateIntention`, `stopExperiment`, `deleteExperiment`; `FinishOutcome.experimentDay`; `SessionRun.experimentId`.
- **Where the plan asks to look before typing:** component props (`PageHeader` action, `ButtonLink`, `Chip`, `TextPicker`, `Button` variants), colour tokens, the plural-key convention of the i18n test, and the service-test helper that goes through a run. Each such place names the file to copy from.
