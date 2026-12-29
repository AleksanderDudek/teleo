# Teleo – modlitwy i afirmacje · prayers & affirmations

> gr. *τελέω* — "to bring to completion, to fulfil". Don't just read it — **say it, and finish it.**

Teleo is a free, local-first Progressive Web App that helps you speak prayers, affirmations and
passages **aloud**, sentence by sentence. Speech recognition transcribes what you said, a matcher
compares it with the source text (≥ 90% of the words, then 80% and 70% on later tries; zero extra words) and only verified sentences
count. Repetitions, streaks, levels and achievements grow a quiet little garden — no accounts, no
servers, no tracking. Polish 🇵🇱 and English 🇺🇸.

- **Private by design:** all data lives in your browser (IndexedDB). Nothing is sent to us — there is
  no "us" server. Exception: in some browsers (e.g. Chrome) the built-in Web Speech recognizer sends
  audio to the browser vendor; the app says so before the first use (the Whisper engine keeps audio on
  the device). Audio is never stored.
- **Works offline** once installed. Browser speech recognition may need the network; the optional
  **offline Whisper engine** (Settings → Speech, 70–107 MB download) recognises speech entirely on the
  device — also in Firefox.
- **Costs nothing to run:** static files on GitHub Pages.

<p align="center">
  <img src="public/screenshots/player-narrow.png" alt="Live checking of the Our Father, sentence by sentence" width="230" />
  <img src="public/screenshots/today-narrow.png" alt="Today: streak, daily goal and level" width="230" />
  <img src="public/screenshots/progress-narrow.png" alt="Progress: a garden that grows with every level" width="230" />
</p>

## What it does

- **Live listening (default):** start a session, tap the microphone once and just keep praying — each
  sentence is checked as you speak it; heard words ink in, a finished sentence gets a quiet “Great!”
  and the next one is already listening. Repeated items show a counter (`Chwała Ojcu · 3/10`).
  Tap mode (one utterance per tap) is one switch away.
- **Honest checking:** a sentence counts when enough of its words were said and nothing was added — 90 % on
  the first try, 80 % on the second, 70 % from the third on (recognition slips such as missing Polish letters,
  words written together or apart and misheard words are forgiven; fillers like “um” ignored).
- **Texts & sessions:** builtin public-domain prayers (PL/EN, incl. the Rosary decade and Psalm 23),
  a library of over 300 prayers (EN and PL, among them an Orthodox prayer book) filtered by what you pray for
  (nine areas of life, 43 needs), and original affirmations, your own texts with automatic sentence/line splitting and manual
  split/merge, sessions of up to 333 sentences with repetitions and drag-and-drop ordering.
- **Calm gamification:** XP, 20 plant-themed levels (then “circles”), 65 achievements (every text gets
  its own automatically), streaks with freezes, daily goal, comeback and “steady rhythm” rewards.
- **Bible challenge:** read the whole Bible aloud (KJV or Biblia Gdańska) in readings of about a minute that always
  end on a finished sentence — about a year at 15 minutes a day; progress by book, Bible achievements, offline.
- **Golden quarter-hour & leaderboard:** 5–15 minutes a day earn double points; points by day/week/month against
  your own best and against friends who send their card by link (no accounts, no server). Share your day — or a
  finished session — as a card.
- **Feels like an app:** installable PWA (“Install Teleo” in Settings, steps for iPhone), sticky back button and title
  bar, tab bar that scrolls to the top on a second tap, smooth screen transitions, bottom-sheet dialogs, offline.
- **Memory mode & listen first:** say a text from memory (first letters → every other word → hidden;
  words appear as you say them) and optionally hear each sentence read aloud before you say it.
- **Progress:** heatmap, weekly first-try success, per-text statistics, achievement gallery.
- **One language at a time:** Polish or English, taken from the browser and changeable in Settings; each language
  has its own prayers, texts, sessions and Bible.
- **Your data, yours to keep:** everything stays on the device; “Your data” makes a backup file (optionally
  password-protected, AES-256) to download or save to Files / iCloud / Google Drive / e-mail, restores it after
  showing what it holds, and can undo a restore.
- **Daily tasks and a history:** any text as a task (say it N times a day for D days, counted in every session),
  and every session on record — what it was about and what was done.
- **Yours only:** reminders at fixed hours — calendar (.ics) events for the hours and the tasks, optional device
  notifications and an app-icon badge — delete-everything, light/dark theme, three text sizes, keyboard
  (Space = microphone), screen stays on in sessions.

Changes: [CHANGELOG.md](CHANGELOG.md) · Product spec: [docs/TELEO_SPEC.md](docs/TELEO_SPEC.md) · decisions: [docs/DECISIONS.md](docs/DECISIONS.md)
· implementation plan: [docs/superpowers/plans/2026-09-25-teleo-v1.md](docs/superpowers/plans/2026-09-25-teleo-v1.md)

## Development

Requirements: Node ≥ 22.22 (24 recommended), npm.

```bash
npm ci
npm run dev          # http://localhost:5173/teleo/
npm run test         # unit + component tests (Vitest, watch mode)
npm run test:e2e     # end-to-end (Playwright; first run: npx playwright install chromium)
npm run lint         # oxlint
npm run build        # type-check + production build → dist/
npm run preview      # serve the production build at http://localhost:4173/teleo/
```

Speech recognition needs a secure context: `localhost` works; on a phone use the deployed HTTPS URL.

End-to-end tests replace `SpeechRecognition` with a scriptable fake (`e2e/fakeSpeech.ts`) that
"says" the sentence on screen — in echo (tap) or streaming (live) mode. Playwright's headless shell
has no speech service (calling the real `SpeechRecognition.available()` crashes it), so every test
that reaches a microphone screen installs the fake.

## Deploying to GitHub Pages (free)

The GitHub Free plan only serves Pages from **public** repositories.

Live at **https://aleksanderdudek.github.io/teleo/** (repository `AleksanderDudek/teleo`).

1. Pages is served from **GitHub Actions** (Settings → Pages → Source). The app is built for the
   `/teleo/` path; for another repository name change `BASE` in `vite.config.ts`.
2. Every push to `main` runs `.github/workflows/deploy.yml` (lint, unit tests, build, deploy).
3. The GitHub Free plan only serves Pages from **public** repositories.

Pull requests run `.github/workflows/ci.yml` (lint, type-check, unit and e2e tests).

## Project layout

```
src/domain/     pure business rules (segmenter, matcher, gamification, sessions, time) + unit tests
src/db/         Dexie (IndexedDB) schema and row types
src/services/   DB-coupled use cases (one transaction per user event)
src/screens/    route screens · src/components/ shared UI (ui/ primitives, brand/ figures, icons/) · src/i18n/ PL + EN strings
public/         icons, privacy policy · e2e/ Playwright tests
```

## Licence & content

© 2026 Aleksander Dudek — **all rights reserved** (see [LICENSE](LICENSE)). The code is public to read,
but it may not be used, copied, modified or redistributed without prior written agreement. Builtin texts are traditional public-domain prayers (Polish liturgical wording, English
traditional wording, Psalm 23 KJV), original affirmations written for this project, and the prayer library built from
contemporary spoken prayers (each in English and Polish, one of the two a translation made for this project), and an
Orthodox prayer book (Polish liturgical wording and translations, English translated for this project). Fonts:
Alegreya, Alegreya SC and Instrument Sans (SIL Open Font License). Icons: Phosphor Icons (MIT) and
custom Teleo Glyphs; the illustrated figures are drawn in code for this project. Bible texts: King James Version (Pure
Cambridge Edition) and Biblia Gdańska (1881), public domain, via scrollmapper/bible_databases; deuterocanonical books: the KJV Apocrypha (public
domain, eBible.org) and the Wujek Bible, 1911 printing (Emendatio transcription, CC0).

Teleo is free, with no ads and no tracking. If it helps you: [buy the author a coffee](https://buymeacoffee.com/atd_uriel) (in Poland: [buycoffee.to](https://buycoffee.to/uriel)).
