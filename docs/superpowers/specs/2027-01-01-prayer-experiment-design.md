# Prayer experiment — design

Date: 2027-01-01 · Status: approved by the owner, not yet planned · Decision number: DECISIONS #188

## What it is

A prayer experiment is a fixed run of calendar days (7, 15, 30, 60, 90 or a custom length) during which the user says
one chosen prayer every day, brings one personal request to God, and keeps a short note per day about what changed.
It answers the question "what happens when I pray this, for this, every day for a month?".

An experiment always has a place for the user's own request:

- **A novena** already holds timed moments for one's own words, so it is prayed as it stands.
- **An ordinary prayer** is followed by one extra step: the existing own-words moment (microphone off, clock running)
  showing the intention the user wrote when setting the experiment up (a general prompt when none was written). The step is left out when the prayer already
  holds an own-words moment of its own.

## Decisions taken with the owner

| Question | Decision |
| --- | --- |
| A missed day | The period is calendar time. A missed day stays a visible gap; the end date does not move. The result reads e.g. 26 of 30. |
| A novena in a longer period | It repeats in rounds until the period ends. |
| The own-request step | A timed own-words moment, with a written intention shown on screen. |
| How many at once | Any number of experiments side by side; one free-text note per day. |
| Prayer per day | One prayer (or one novena) for the whole period. |

## The request step in the player

The step is the own-words moment exactly as DECISIONS #181 made it: the microphone is off for the whole moment
(nothing is heard, transcribed or stored), a clock counts up, the button opens after `ownWordsMin` (30 s by default)
and at `ownWordsMax` (600 s by default, ten minutes) the run ends by itself. Both limits stay the global settings;
an experiment has no length of its own for the moment.

One thing differs: in this step the button reads **"It is done. Teleo. AMEN"** (Polish: **"Wykonało się. Teleo.
AMEN"**, after John 19:30 in UBG) instead of *I have finished*. It is the closing act of the day's prayer. The label
applies only to the request step an experiment adds — the last entry of an experiment's run — and not to moments
inside a novena or any other prayer, where the prayer goes on after the button.

## Rules — `src/domain/experiment/` (pure, written test-first)

- **Length.** Presets 7, 15, 30, 60, 90. Custom: a whole number from 1 to 365. When a novena is chosen the presets
  are multiples of its length instead (for nine days: 9, 27, 54, 90); a custom length stays free, and a period that
  ends mid-round simply ends there.
- **Days.** Day N is `startDay + N − 1`, in day keys that respect the `dayStartHour` setting. The experiment starts
  on the day it is created.
- **Standing** (`experimentStanding(row, today)`): the day number today, whether today is prayed, days prayed, days
  missed so far, days left, and a state:
  - `active` — today lies inside the period and the experiment was not stopped;
  - `finished` — today lies after the last day;
  - `stopped` — the user ended it early.
- **Counting a day** (`withDayPrayed(row, today, now)`): adds today to `prayed` once; returns the same row when today
  is already there, when the period is over, or when the experiment is stopped. A clock set back never removes a day.
- **The novena's day** to pray is `(days prayed mod novena length) + 1`. A missed calendar day therefore never skips
  any of the novena's words; the rounds follow the prayers said, the period follows the calendar.
- **The request step** (`needsRequestStep`): true for an ordinary prayer none of whose sentences is an own-words
  moment (`isOwnWords`); false for a novena.
- **Notes.** One note per day key, trimmed, at most 2000 characters; an empty note removes the entry. Notes may be
  written for any day from the first to today, also after the experiment has finished or was stopped. Never for a day
  ahead.

## Data — table `experiments` (Dexie v14)

```ts
interface ExperimentRow {
  id: string
  lang: Lang
  /** The prayer's title when the experiment began: shown even when the prayer is gone. */
  title: string
  /** What the user asks God for; shown in the request step and on the experiment's page. May be empty. */
  intention: string
  prayer: { kind: 'text'; textId: string } | { kind: 'novena'; novenaId: string }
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
```

Index: `id`. New table only, no data migration. It is added to `ALL_TABLES`, to the backup validator (optional, so
older backup files still restore) and to the e2e backup round trip. A note is the user's own data: `hasOwnData`
counts an experiment, and `protectionChanged()` is called after creating one and after saving a note.

An experiment is listed under the interface language it was created in, like texts and sessions.

## Service — `src/services/experiments.ts`

- `createExperiment({ prayer, days, intention })` — validates, writes the row.
- `startExperimentDay(id)` — prepares the hidden texts and starts a run:
  - ordinary prayer: the run has two items, the chosen prayer itself and then a hidden one-sentence text
    `experiment:<id>.request` holding `[… <intention>]` (rewritten when the intention changed). Playing the real
    prayer keeps its history whole: *Said*, recitations, statistics and favourites go on as usual. With no request
    step the run has the prayer alone.
  - novena: the day's words are written as a hidden text `experiment:<id>.novena.<textIndex>`, in the user's
    grammatical form, as `writeNovenaDay` does — but without the `novena` field, so a novena the user prays on the
    Novenas screen is not moved by the experiment.
  - Hidden texts carry `source: 'experiment'`; `isListedText` keeps them out of every list and they earn no per-text
    achievements.
  - `startRun` gains `{ kind: 'experiment', experimentId }`; the run row remembers `experimentId`.
- Counting happens inside `finishRun`, in the transaction that ends the run, under the novena's condition: every
  entry settled and at least one accepted. `FinishOutcome` gains `experimentDay?: { id, counted, finished }`.
- `saveExperimentNote(id, day, text)`, `updateIntention(id, text)`, `stopExperiment(id)`, `deleteExperiment(id)`
  (removes the row and its hidden texts with their sentences).
- If the chosen prayer was deleted or the novena's file cannot be loaded (offline before it was ever opened), the
  experiment's page says so in plain words and offers no *Pray today*; notes stay reachable.

## Screens — `src/screens/Experiments/`

- **`/experiments`** — the experiments under way, then finished and stopped ones. Header button *New experiment*
  (secondary). Empty state explains the idea in two sentences and holds the one lit button.
- **`/experiments/new`** (route handle `{ form: true }`) — three fields: the prayer (picker over the listed library
  and own prayers; a novena is chosen from its own page, which opens this form with `?novena=<id>`), the period (preset chips plus a custom number), the intention. One lit
  button, *Begin*. Opened from a prayer's page, the prayer is filled in already.
- **`/experiments/:id`** — the intention; a day grid (prayed, missed, today, ahead); the lit button *Pray today*
  (secondary and reading *Pray again* once today is prayed); the journal: every day from the first to today, newest
  first, each with its note, editable in place and saved as the user types. *Stop the experiment* and *Delete* sit
  in a fold at the bottom, each behind a confirmation.
- **Summary** after an experiment's run — a note field for today ("What changed? What did you notice?"), saved as
  the user types, and a link to the experiment's page.
- **Today** — an `ExperimentCard` per experiment under way: its prayer, "day 12 of 30", prayed today or not.
- **A prayer's page** — an `ActionTile`, *Begin an experiment with this prayer*.
- Entry point to the list: beside Novenas, wherever that screen is reached from.

All strings through i18n, identical keys in `pl.json` and `en.json`; 44 px touch targets; one lit button per screen;
nothing wider than the phone.

## Left out of the first version

A different prayer per day; achievements; reminders of their own; sharing; exporting the journal; changing the
prayer or the length mid-way (stop and begin a new one); more than one note per day.

## Tests

- Domain: standing at every edge (first day, last day, the day after, stopped, clock set back, `dayStartHour`),
  counting once a day, the novena's rounds across missed days, presets for a prayer and for a novena, the request
  step rule, note limits.
- Service (`fake-indexeddb`): create; start for a prayer with and without a moment of its own; start for a novena
  leaves `novenas` untouched; `finishRun` counts once and only for a run gone through; notes; stop; delete clears
  hidden texts.
- Backup: validator accepts files with and without the table; e2e round trip carries an experiment and its notes.
- e2e: create an experiment from a prayer's page, pray the day with the fake speech engine, write a note on the
  summary, reload, find day and note on the experiment's page.
- Content/i18n: the existing key-set test covers the new strings.

## Documentation

DECISIONS #188 (this design in brief) and a line in `CLAUDE.md` under *Layout & conventions*.
