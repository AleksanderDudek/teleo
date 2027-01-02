# Decision log

Decisions taken where `docs/TELEO_SPEC.md` was silent, ambiguous, or out of date with the
tooling available when the project was initialised (2026-09-25). Newest entries at the bottom.
Each entry: **decision** — why.

## Tooling

1. **Scaffold = official `create-vite` React + TS template (Vite 8, TypeScript 6, oxlint).** —
   "Current stable" per spec §3. TypeScript 7 (native) exists, but the template still pins 6.x
   and parts of the ecosystem (e.g. typescript-eslint) do not support 7 yet. The template ships
   oxlint instead of ESLint, so linting uses oxlint (+ `jsx-a11y` plugin for accessibility).
2. **react-router 8 in data mode (`createHashRouter` + `RouterProvider`) instead of `<HashRouter>`.** —
   Same hash URLs (no 404 on GitHub Pages refresh), plus `useBlocker` to confirm leaving a running
   session and route-level lazy loading.
3. **Node 24 in CI and current GitHub Action majors** (checkout v7, setup-node v7,
   upload-pages-artifact v5, deploy-pages v5). — Vitest 5 and react-router 8 require Node ≥ 22,
   so the spec's `node-version: 20` would fail the build.
4. **Tests run in two Vitest projects**: `unit` (Node, `*.test.ts`) and `dom` (jsdom, `*.test.tsx`).
   — Domain modules are tested without any DOM, which enforces the "pure, no DOM dependency"
   requirement of spec §14 stage 2. `TZ=Europe/Warsaw` is forced for deterministic day logic.
5. **Strict TS extras** `noUncheckedIndexedAccess` and `noImplicitOverride`; `erasableSyntaxOnly`
   (template default) means no `enum`/`namespace` — string-literal unions are used instead.
6. **Fonts are self-hosted** (Alegreya for spoken text, Instrument Sans for UI) — no Google Fonts
   CDN, so no third-party requests (privacy) and the app renders identically offline.
7. **Production CSP via `<meta>`** (GitHub Pages cannot set headers). Only `'self'` plus Hugging
   Face origins (opt-in Whisper model download, v1.1).
8. **PWA updates use `registerType: 'prompt'`** — an auto-update could reload the page in the middle
   of a prayer session; the user reloads when convenient.
9. **Nothing is pushed to GitHub automatically.** Creating the (public) repository publishes the code
   and commit metadata; the owner does it with the steps in README.

## Data model

10. **Boolean fields are not Dexie indexes** (`texts.archived`, `sessionTemplates.pinned`,
    `attempts.accepted` from spec §10). — IndexedDB cannot index booleans; such an index silently
    stays empty. Those filters run in memory on small tables.
11. **`SessionRun.plan` stores `PlanEntry` objects** (`segmentId`, `textId`, `block`, `fullText`) and
    per-entry progress in `entries`. — A plain `segmentId[]` cannot tell which repetition of a text a
    segment belongs to, which spec §8.4 needs to count text repetitions ("Hail Mary ×10 → 10").
12. **Settings live in three rows of `settings`**: `app` (user preferences), `game` (freezes, cached XP
    total, counters that are not derivable from daily stats) and `meta` (schema/seed versions, backup
    timestamps).
13. **Extra fields**: `Segment.archived`, `DailyStats.{morning, evening, lastActivityAt,
    firstTryAccepted}`, `TextStats.{consecutiveFirstTry, bestConsecutiveFirstTry, memoryRuns,
    lastPracticedAt}`, `TextItem.builtinKey`, `SessionTemplate.{source, archived, lang, builtinKey,
    lastUsedAt, createdAt}`, `SessionRun.{title, textId, entries, lastActivityAt, mode}`. — Needed by
    achievements (`time.*`, `text.perfect`, `text.memory`), history-preserving edits and resume.

## Rules the spec left open

14. **Word count** = whitespace-separated chunks containing a letter or digit ("I'm" = 1 word). Used
    for XP (`5 + words`), segment length limits and editor hints. Coverage uses matcher tokens.
15. **Streak** = number of *active* days in the current chain; frozen days bridge a gap but add
    nothing (spec §9.7: "liczy się do ciągłości", not to `streak.N`). The chain may end today or
    yesterday (then the streak is "at risk" until the user speaks today).
16. **Freeze consumption** happens when the app opens: a gap of missed days is bridged only when the
    freezes cover the *whole* gap; otherwise the streak ends and the freezes are kept for later.
17. **Freeze earning**: +1 every time the streak reaches a multiple of 7 (7, 14, 21 …), max 2 stored.
18. **Comeback** = first activity after ≥ 3 full idle days (last active day ≥ 4 days ago).
19. **Morning** = accepted segment at local hour ∈ [day start, 08:00); **evening** = at/after 21:00 or
    after midnight but before the day start.
20. **Weekly rhythm** (`weekly.5of7.x4`) uses ISO weeks (Monday–Sunday).
21. **A session is "completed"** (+25 XP, counts for `session.*`) only when it reached the end with at
    least one accepted segment and **no skips**; a run that reached the end with skips is stored as
    `completed` but earns no bonus and is not counted.
22. **Text repetition** is counted only for blocks that cover the whole text in order; a template
    item with a subset of segments never produces a text repetition.
23. **`text.perfect`**: multi-segment text → one full repetition with every segment accepted on the
    first try; one-sentence text → 10 consecutive first-try accepts (spec §9.5).

## Content

24. **Builtin texts are stored pre-segmented** in `src/content/*.json`. — `Intl.Segmenter` is ICU
    based and ICU differs between browsers; builtin content must split identically everywhere.
    Short "Amen." sentences are merged into the preceding segment (spec §7.2 rule 5).
25. **Builtin language visibility**: after onboarding, builtin texts/sessions in the other language
    are hidden (can be unhidden in the library). The content focus hides the other type
    (prayers ↔ affirmations); "own texts" hides all builtins.
26. **PL affirmation forms**: the builtin "Poranek" set has masculine, feminine and neutral variants;
    the neutral variant rephrases gendered sentences ("Zachowuję spokój i skupienie."). Skipping
    onboarding selects the neutral form.
27. **Default pinned session**: Polish + prayers/both → "Dziesiątka różańca"; Polish + affirmations →
    "Poranne afirmacje"; English + affirmations/both → "Morning affirmations"; English + prayers →
    "Decade of the Rosary"; own texts → none (spec §13 market defaults, chosen via onboarding).
28. **Deleting a user text** removes the text, its segments, per-text stats and per-text achievements
    and drops it from session templates; attempts, daily stats and the XP ledger stay (history).
29. **First-try rate** of a run = first-try accepts / (accepted + skipped): a skipped sentence counts as
    a failed first try.
30. **Text day streak** (`text.streak.*`) advances on full-text repetitions, not on single sentences.
31. **Freeze bridging also runs inside the first accepted attempt of a day** (not only at start-up): an
    installed PWA resumed from memory could otherwise compute the streak multiplier and the 7-day
    freeze award on a broken chain.

## Matcher details (spec §6 left open)

32. Quote marks around a word don't block contraction expansion (`‘I’m’` → "i am"); `'re → are` for
    any word; `'d → would` only after pronouns/question words (so KJV `Hallow'd` near-matches
    "hallowed").
33. Digit tokens never near-match (`10000` ≠ `10001`); two digit groups merge only across a
    (narrow) no-break space followed by exactly three digits.
34. Polish number words are also recognised without diacritics (`dwadziescia` → 20), except `piec`
    (a common noun).
35. A one-letter difference in a longer word is a tolerated recognition error, which also accepts a
    different grammatical gender (`wdzięczna` for `wdzięczny`) — accepted trade-off of spec §6.3.
36. `empty`/`emptySource` results carry zero counts, no ops, index −1 and an empty transcript; the
    transcript of a result is the alternative exactly as received.

## Segmenter details

37. Abbreviation protection (spec §7.2) means a sentence ending in `itd.`, `itp.`, `r.` or `Dr.` merges
    with the next one; the user can split it in the editor.
38. ICU does not treat `…` as a sentence end; the segmenter splits after `…` + capital letter itself.
    Zero-word segments (`* * *`, `—`, emoji-only) are dropped; split points only count punctuation at
    the end of a word (`8:00` is not one).

## Live mode (owner request, 2026-09-25)

39. **Live mode = hands-free, on by default.** One continuous Web Speech recognition per session; each
    sentence is checked in real time and the next one starts listening immediately. Tap mode (one
    utterance per tap) stays available via the toggle in the player; with a non-streaming engine
    (Whisper) hands-free falls back to the spec's "auto-listen 600 ms after an accepted sentence".
40. **Acceptance rules are unchanged** (≥ 95 %, zero extra words); only the moment of evaluation
    changes. A sentence is accepted from interim results when every word was heard; below 100 %
    coverage (≥ 20-word sentences) only once its last word was heard, or on a pause.
41. **Spill-over is not "extra"**: words after the matched sentence belong to the next one. Up to 3
    leading words repeating the previous sentence's tail may be skipped (cost 0.5 each, so a genuine
    repetition such as `I am calm ×3` is never swallowed).
42. **Failed attempts in live mode**: a pause ≥ 1.5 s after a wrong attempt, more than `sentence + 8`
    words without a match, or an immediate restart of the sentence after a slip (restart detection)
    each record one rejected attempt; the user just says the sentence again — listening never stops.
43. **The "Great!" beat never blocks**: the praise pill and a check on the previous line appear while
    the next sentence is already shown and heard. Achievements unlocked mid-session appear as a quiet
    line under the praise (toasts would cover the text); the summary lists everything.
44. **Repetition counter** comes from `PlanEntry.item`: repeated one-sentence items show pips `k/N`,
    multi-sentence items show `Title · k/N`.

## Stage 7–8 details

45. **Reminders are .ics only** (spec §12 main solution: a daily recurring event with a floating local
    time and an alarm). The optional in-app/Periodic Background Sync notification is not implemented —
    it would need custom service-worker code for a feature Chrome only offers to engaged, installed
    PWAs; the calendar works everywhere.
46. **Backup import replaces everything** in one transaction after full validation, then reloads the app
    at Today (language, theme and stores follow the restored data). Delete-all requires typing the
    confirmation word.
47. **Memory mode**: chosen when starting a text or session (first letters / every other word / hidden);
    words reveal as they are said in live mode; the press-and-hold hint marks that sentence as hinted.
    Only a full repetition at the hidden level with no hinted sentence counts for `text.memory`.
48. **Listen first** pauses the microphone while speechSynthesis reads the sentence (the recogniser
    would otherwise hear the synthetic voice and accept it), then resumes listening; a time limit
    guards engines that never fire `end`.
49. **Figures use the sans face**: Alegreya's old-style zero reads like the letter "o" in statistics.
50. **Resume is offered only for runs with at least one processed sentence**; an untouched run is simply
    started again.
51. **Live mode and alternatives** (spec §5.2 "check all alternatives"): while streaming, the tracker
    follows the best hypothesis (word offsets must stay consistent between updates); when a pause
    settles a sentence, every hypothesis is evaluated. Tap mode always evaluates all of them.
52. **Recogniser restarts and revisions** in live mode: unmatched words are carried into the next
    recognition (a sentence spoken across a restart still counts; starting it again after the
    interruption is not a slip), and the end of the last accepted sentence is re-located by matching
    it again whenever interim words are revised.
53. **An empty capture is not an attempt**: "I didn't hear anything" is shown, but nothing is recorded
    (an accidental tap must not cost first-try credit). Live mode ignores silence the same way.
54. **Transcripts of rejected live-mode windows are stored** like any other attempt when "Save
    transcripts" is on (useful to understand rejections); turning the setting off stores none.
55. **Segments needed by an unfinished run are archived, never deleted**, when a text is edited or the
    affirmation form changes, so the run can still be resumed and finished.

## Offline Whisper engine (stage 8a, spec §5.3)

56. **Models `onnx-community/whisper-tiny` and `onnx-community/whisper-base`, dtype `q8`** (`encoder_model_quantized.onnx`,
    `decoder_model_merged_quantized.onnx` + 5 JSON files: ≈ 44 MB / ≈ 80 MB, checked with the Hub API). — The smallest complete
    set: `q4`/`bnb4` decoders keep fp32 token embeddings (87 MB / 124 MB) and fp32 is 2.5× bigger without a measurable gain on
    Polish test sentences; on single-threaded WebAssembly a q4 encoder was ~12 % slower than q8. Sizes shown to users include
    the 27 MB runtime (tiny ≈ 70 MB, base ≈ 107 MB).
57. **WebGPU when the device has an adapter, WebAssembly otherwise.** The same q8 files run on both (onnxruntime runs the int8
    ops it lacks on the GPU on the CPU); measured on an Apple-silicon Mac, whisper-base: ≈ 2.2 s per utterance on WebGPU,
    ≈ 2.7 s on WebAssembly. Any WebGPU failure (session or inference) moves the worker to WebAssembly for the session.
    WebAssembly is single-threaded (GitHub Pages cannot send COOP/COEP, so no SharedArrayBuffer); Safari < 26 gets the plain
    (non-asyncify) build, as transformers.js does.
58. **Self-hosted onnxruntime-web runtime under `ort/<version>/`.** A Vite plugin copies the needed files from
    `node_modules/onnxruntime-web/dist` (and serves them from there in dev). The worker reads the binary from Cache Storage and
    passes it as `env.wasm.wasmBinary`, using the loader bundled in `onnxruntime-web/webgpu`: no CDN (the production CSP allows
    'self' scripts only) and no `blob:` imports (`env.useWasmCache = false`). onnxruntime's own
    `new URL('ort-wasm-….wasm', import.meta.url)` references are marked `@vite-ignore`, or Vite would emit a second 27 MB copy.
59. **Cache policy.** Model files live in transformers.js' Cache Storage bucket (`transformers-cache`, keyed by Hub URL) and
    are written only by the explicit download in Settings. At any other time the worker's `env.fetch` answers locally with 404,
    so loading a model never touches the network and a missing file surfaces as `model-missing`. The runtime is stored in
    `teleo-ort` by the same download (the versioned path makes cache-first safe; older versions are pruned) and is also covered
    by a Workbox runtime `CacheFirst` route for `/teleo/ort/`; it is never precached (`globIgnores`). The ~550 kB worker chunk
    is precached (`maximumFileSizeToCacheInBytes` = 3 MiB), so Whisper works offline once downloaded. "Downloaded" means every
    model file and the current runtime are cached — after an onnxruntime upgrade Settings offers a (runtime-only) download
    again rather than fetching 27 MB unasked. Persistent storage is requested with the download; deleting the last model also
    deletes the runtime.
60. **Capture and silence.** `getUserMedia` (mono, echo cancellation, noise suppression) → `MediaRecorder` (one Blob) plus an
    `AnalyserNode` read every 50 ms. A frame is speech when its RMS is ≥ 3× the noise floor (the quietest frame of the last
    5 s) and ≥ 0.008, for at least 150 ms (a tap on the phone is not speech; a steady hum is noise). The utterance ends 1.5 s
    after the last speech, after 8 s without any speech, or at 60 s. The recording is decoded and resampled to 16 kHz mono with
    OfflineAudioContext (pure-JS fallback). The microphone stays open 8 s after an utterance so hands-free continues without a
    new prompt or delay; leaving the screen or hiding the app closes it at once.
61. **Whisper never transcribes silence.** The decoded recording is checked for speech again; without speech the result is
    empty (Whisper invents "Napisy stworzone przez społeczność Amara.org" or loops on silence). Output is capped at
    16 tokens/s + 24 (≤ 440), recordings over 30 s are chunked (30 s windows, 5 s stride), and `[…]` tags and subtitle credits
    are removed from the text.
62. **Engine resolution.** `auto`: Web Speech when the browser has it (live mode), otherwise Whisper if its model is downloaded;
    `whisper`: only with a downloaded model (the UI shows `model-missing` with a link to the speech settings); `webspeech`: only
    Web Speech. Whisper uses tap mode with the hands-free auto-listen fallback; its `stop()` takes seconds and may reject, and
    `useTapCapture` drops a result that arrives after `cancel()` (a skipped sentence must not get a late verdict).
63. **Privacy notice.** When recognition runs on the device (Whisper, or on-device Web Speech) the first-use dialog says the
    audio stays on the device instead of naming the browser vendor.

## Bilingual content library (owner request, 2026-09-26)

64. **Builtin visibility no longer depends on the interface language** (supersedes #25's language gate): both PL and EN
    builtin texts/sessions show together, filtered only by content focus (prayers/affirmations/both/own). The interface
    language still picks the default *pinned* quick-start session (`defaultPinnedSessionKey`) and drives speech
    recognition for texts without a per-segment language override; each text keeps recognising in its own `lang`
    regardless of the UI language. This is how "missing translation → falls back to English" works in practice: a
    builtin only seeded in English (no PL counterpart) simply appears in English for every user instead of being hidden.
65. **New builtin content**: `en.psalm-91` (KJV, public domain) and `en.verses-of-strength` (13 KJV verses on courage and
    strength, incl. Philippians 4:13 "through Christ which strengtheneth me") ship English-only — no Polish translation is
    attempted for Scripture, to avoid misquoting a specific Bible translation from memory. `en.through-christ` /
    `pl.przez-jezusa-chrystusa` are original "I am" identity affirmations framed as "Through Jesus Christ, I am …" (not a
    verbatim copy of any source), written directly in both languages since they carry no translation-accuracy risk; the
    Polish set follows the existing masculine/feminine/neutral variant pattern (#26), rephrasing with God/Jesus as the
    grammatical subject for the neutral form where a plain adjective would force a gender.
66. **The auto-generated "session of the day" stays in the interface language** even though both languages are now
    visible in the library: `dailyItems` filters candidates by `text.lang === uiLang` so one run never switches the
    speech recogniser's language sentence to sentence. Manually built sessions/texts (library, "say now", custom
    templates) are unaffected and can mix or pick the other language freely.


## Redesign "the gilded icon" (Claude Design project *Teleo Design System*, 2026-09-26)

67. **The design system leads the visual language** (tokens, type, icons, motifs, the illustrated cast), the spec keeps
    leading behaviour. The spec's "calm palette (warm white / deep green / gold)" (§11) is superseded by the design's
    palette drawn from the devotional imagery: vellum/umber, lapis for actions, gold leaf for the sacred and the earned,
    cinnabar for the live voice and errors, verdigris for growth, azure for a streak freeze; dark theme "Vigil" (night
    lapis, gold becomes the action colour). The previous palette is kept in the design project's `guidelines/legacy/`.
68. **Phosphor Duotone is generated, not shipped as a font or a React package.** `npm run icons:phosphor` extracts the
    duotone paths of the icons Teleo uses from `@phosphor-icons/core` (MIT, devDependency) into
    `src/components/icons/phosphor.ts`; `<Icon>` renders them and the 20 custom Teleo Glyphs through the same two layers
    (gilded fill + ink outline). Versus the design's icon font: no font-display flash, no whole-font precache, icon names
    are type-checked. Versus `@phosphor-icons/react`: that package carries all six weights per icon (~5× the bytes).
    `lucide-react` is removed.
69. **The devotional photographs of the design (`assets/imagery/`) are not shipped.** Their provenance and licence are
    unverified, and spec §13 allows only public-domain or own content. `ArchFrame` supports an image; the windows hold the
    Guardian and the garden instead, which the design also shows.
70. **The illustrated cast is drawn in code** (`components/brand/Figure.tsx`): fixed pigments, no bitmaps, no network.
    The user's figure is a new preference `AppSettings.character` (default `anna`); backups without it still import
    (validator treats it as optional), an unknown value is rejected.
71. **The Guardian's voice** (first person, warm, never scolding) is limited to: the Today greeting line, the
    encouragement after a rejected attempt (`guardianLine`: extra / different / missing word, or the way out after three
    failures — the precise reason stays in the feedback card below), dialogs about pausing and "How do we check?", empty
    states and onboarding. Nothing is said for an empty recognition — the card's "I didn't hear anything" already is.
72. **Onboarding follows the design's five steps** (welcome · character · what to practise · microphone · goal) but keeps
    what the spec requires and the design left out: the interface language (on the welcome step), the Polish grammatical
    form (on the practise step) and the recogniser's privacy notice before the first use of the microphone (§5.2, on the
    microphone step). The character picker is a radio group (single choice), not the design's pressed buttons.
73. **Accessibility over literal fidelity where they conflict.** The microphone's inner gold hairline is a span, not an
    `outline` (which would have hidden the focus ring); the stop icon on the cinnabar disc uses the paper colour (the
    design's fixed ivory failed 3:1 on the dark theme's lighter cinnabar). Figures are `role="img"` with a name, or
    hidden when the name is already written next to them.
74. **`<Card>`'s default padding lives in the components layer** (`.card-pad`), so a padding utility passed by a screen
    wins. Before, `cn` joined `p-5` and e.g. `p-0` without merging and the CSS order silently kept `p-5`.

## Bible challenge, golden quarter-hour, leaderboard, sharing (owner request, 2026-09-27)

75. **Golden quarter-hour** (all content): sentences said while today's reading time is between 5 and 15 minutes earn
    ×2 XP, stacked on the streak multiplier; before and after it XP is plain (no penalty, spec §9.1). It promotes a daily
    5–15 minute habit without punishing short or long days. Achievements for days with ≥ 15 minutes (1/7/30/100/365).
76. **Reading time is an estimate from accepted words** (EN 140, PL 110 words/min; `domain/reading/pace.ts`), stored as
    `DailyStats.readingMs` (optional for old rows and backups). Recogniser durations differ between live and tap mode and
    engines, and pauses would pad them; words said cannot be padded. The same pace sizes Bible readings.
77. **Gratification per sentence**: a synthesized Web Audio chime (no audio files) that climbs a pentatonic scale with
    first-try sentences in a row (pentatonic: consecutive notes never clash), a fuller chord for a finished text, goal or
    level; gold sparks; the XP just earned; a combo pill from 3 in a row. "Sound effects" switch, on by default; audio is
    unlocked by the microphone tap and never plays while the page is hidden. The chime is soft on purpose: in live mode the
    microphone is open (echo cancellation and the recogniser ignore short tones in practice).
78. **Heard words in live mode** get a gilded marker (gold-soft background, gold underline, joined across spaces) plus a
    coverage bar; unheard words keep ≥ 3:1 contrast (large text). The marker and bar live outside the sentence's text
    node so its text stays exactly the sentence (e2e fake speech reads it).
79. **Sharing** follows gym-training-tracker: system share sheet with a 1080×1080 card drawn on canvas (square fits every
    feed uncropped), else copy + X/Facebook/WhatsApp links + download, and a preview of the exact text first. Polish posts
    use nominal phrasing or plurals keyed on the sentence count, so no gendered verbs are needed. The card uses the user's
    figure (fixed pigments serialise cleanly into an image).
80. **Support link** `https://buycoffee.to/uriel` (same as gym-training-tracker), with the same rules: never during a
    session, never blocking, once per screen — the session summary (without a second Guardian) and Settings. The Guardian
    offers a practice tip that changes daily first, so the block is worth reading on its own.
81. **No global leaderboard.** There is no server (project principle), and religious practice is GDPR art. 9 special-
    category data; a global board would need accounts and a processor. Instead: a **personal board** (current day/week/
    month vs your own periods; weeks Monday–Sunday) and a **friends board built from links**: a challenge link carries a
    small versioned card (name, figure, streak, current day/week/month points, a random per-install id); opening it adds or
    updates that friend on this device only. Cards are strictly validated (size, keys, ranges); your own and older cards
    are ignored; a friend's card from an earlier period counts as 0. `/friend` is reachable before onboarding.
82. **Bible texts**: KJV Pure Cambridge Edition (EN) and Biblia Gdańska 1881 (PL), both public domain (spec §13), from
    scrollmapper/bible_databases. Not the "KJV" module there (GPL because of its Strong's markup); the four verses empty in
    the PCE file are filled with the same public-domain words from the 1769 KJV file. Modern Polish Catholic translations
    are copyrighted, so Gdańska is the public-domain choice. All-caps chapter openings ("IN the beginning") are normalised;
    divine names printed in capitals (LORD, GOD) are kept.
83. **Readings of about one minute that always end on a finished sentence** (the "free edition" length; one constant, so a
    longer paid length could be added without changing ids): the planner closes at the first sentence end after a minute
    of words, at a chapter end once 60 % of a minute is read, at a `;`/`:` after 2.5 minutes, at any verse end after 4, and
    folds a short book tail into the previous reading. It runs at build time (`npm run bible`) and the plan ships as data,
    so reading ids (`<translation>.<BOOK>.<index>`) are stable. Result: ≈ 5,000 readings per translation, median ≈ 1.1 min
    ≈ the whole Bible in about a year at 15 minutes a day.
84. **Bible files are fetched on demand and runtime-cached** (stale-while-revalidate, `teleo-bible` cache), never
    precached: ≈ 9 MB in all. A book read once works offline.
85. **A reading is materialised as a hidden text** (`source: 'bible'`, sentences as segments, long ones split like spec
    §7.2) when started, and played as an ordinary run, so the matcher, XP, streaks, goal and golden quarter-hour need no
    special case. Hidden from the library, pickers and the session of the day (`isListedText`). Per-text achievements are
    not evaluated for readings (they would add ~13 rules × 5,000 texts to the gallery).
86. **A reading counts when every sentence was said or skipped** (skipping needs three failed tries; unusual names can
    defeat a recogniser), stored once in `bibleReadings`; XP comes only from sentences said, and a run with a skip gets no
    session bonus. Books count in whichever translation they were finished; testaments and the whole Bible follow from
    books. The next reading continues after the last one finished, wrapping round to any left behind.
87. **Where the challenge appears**: its own screen `/bible` (reached from Library and Today) instead of a sixth tab. The
    Today card shows for users who chose prayers (or both) in onboarding, or who already started — worldview neutrality
    (spec §1) for users who chose affirmations only.
88. **Storage v2**: Dexie version 2 adds `bibleReadings` and `friends` (new tables only, no data migration). Backups list
    them as optional tables: older backups still import (read as empty), and older app versions ignore the extra keys.

## Polish recognition: words said but not counted (owner report, 2026-09-27)

89. **The matcher, not the model, is the lever.** In Chrome/Edge/Safari the Web Speech engine is the vendor's cloud
    model — the strongest free Polish recogniser, which the app cannot replace; the in-browser Whisper tiny/base are
    weaker in Polish and `small` (~250 MB) is too slow on phones. Lowering the pass mark for everyone would break the
    honest-checking promise (spec §6.1). The failures come from systematic recogniser artefacts, so those are forgiven:
    - **split / merged words** — one source word said as two spoken words, or two as one (`niekształtowna` →
      `nie kształtowna`, `w niebie` → `wniebie`), accepted when the pieces make up *exactly* that word (ignoring only
      diacritics and spellings of one sound), so a short extra word glued to a neighbour is still an extra word;
    - **Polish sound keys** — `ó`=`u`, `rz`=`ż`, `ch`=`h` (`Bóg`/`bug`, `morze`/`może`) count as a near match at any
      word length; Polish only (in English `ch` and `h` differ). Compared next to the diacritic-free form, never
      instead of it (`wiekow` must still match `wieków`).
    Both apply in strict mode, in tap and live mode and in live highlighting (one alignment for all).
90. **Gentle mode needs 85 % of the words** (was 95 % like strict; a different word still only counts as missing, extra
    words still fail). One word may be lost from 7 words up. Opt-in: the Guardian offers "Check more gently" after two
    failed tries on one sentence that were nearly right (nothing extra, ≥ 75 % of the words said).

## One language at a time (owner request, 2026-09-27)

91. **The language comes from the browser**, not an onboarding question: the first launch takes Polish when the
    browser prefers it, English otherwise (`detectUiLang`); Settings can change it later. The onboarding welcome step
    no longer shows a language picker.
92. **One language at a time** (supersedes #64): the interface language is also the language of the prayers and
    texts, the sessions, the Bible translation (KJV for English, Gdańska for Polish), the text editor and the
    microphone test. Other-language texts, sessions and Bible progress stay stored (and in backups) and come back
    when the language is switched. Listing rules live in `domain/text/visibility.ts` (a user session takes the
    language of its texts). Removed from the interface: the library's language chips, PL/EN labels on text cards,
    the language choice in the editor, the mic test and the Bible screen; the Polish grammatical form is shown only
    for Polish. On a language switch, if no session of the new language is pinned, its default one is pinned so Start
    offers something straight away. The language switch itself names each language in its own language
    ("Polski", "English") so everyone can find theirs.

## Coverage ladder (owner request, 2026-09-27)

93. **Each try of a sentence is gentler: 90 % → 80 % → 70 %** (supersedes spec §6.1's 95 %, the §6.4 strict/gentle
    modes and #90). The coverage a try needs follows the rejected tries on that sentence in this run
    (`run.entries[i].attempts`, so it survives pause/resume): 90 % on the first, 80 % on the second, 70 % on the third
    and every later one; each new sentence — and each repetition of it — starts at 90 % again. "At least" stays
    literal (`ceil`), so a sentence under 10 words needs every word on its first try and a 2–3-word one needs every
    word on every rung. `COVERAGE_LADDER` / `coverageNeeded` in `domain/matcher/evaluate.ts`; the live tracker takes the
    rung with its target, and the player re-sets the same sentence with the next rung after a rejection so the words
    already heard (a fresh start after a slip) are checked again at once. The skip-after-three-fails rule stays.
    The spec §6.6 cases keep their inputs; on the first try two words left out of 20 (90 %) now pass, three (85 %) fail.
94. **A misheard word is a word not said, on every rung** (the old gentle-mode rule for everyone): it lowers coverage but
    never rejects on its own — the recogniser often writes a word said differently. A word *added* to the text still
    fails the try (spec §6.1/2); so does a word glued to a neighbour. The Strict/Gentle setting and the Guardian's
    "Check more gently" offer are gone; Settings explains the ladder, the feedback card says what the next try needs,
    "How do we check?" describes it. Each attempt stores the coverage it needed (`Attempt.threshold`, replacing
    `strictness`, per spec §6.4's "stored with every attempt"); older rows and backups keep their `strictness` key
    and still import. The onboarding microphone check uses the last rung (70 %); the mic test the first (90 %).

## Support banners, session sharing, mobile shell (owner request, 2026-09-29)

95. **Support ribbon at the top** (supersedes #80's "summary and Settings only"): a thin (36 px) gilded band under the
    status bar, sticky, one tap to buycoffee.to, not dismissible (owner: "visible all the time"). It is on every screen
    outside a session — all tab screens, sub-screens, editing forms and the session summary — and never in the session
    player (a prayer in progress), onboarding or the friend-invitation page. No animation, one line.
96. **Support window at the bottom**: a full-width night-lapis stained-glass panel (fixed pigments, the same painted
    panel in both themes) with the Guardian, his word for today (kept from #80), one line about the free app and a gold
    "Buy a coffee" button. At the end of every tab screen and of the session summary; editing forms (text editor,
    session builder) leave it out. It replaces the Settings and summary support cards (one ask per screen); a second
    Guardian on the summary is accepted — the owner asked for the angel there.
97. **After a session: share the session**, not only the day — its title, sentences said, first-try rate, points and
    streak (plus the Bible share after a reading) as the same 1080×1080 card and a post (#79's rules: nominal Polish,
    preview first). It sits right under the numbers; "Share today" stays on Today. The next step (home / again / next
    reading) is a sticky thumb-zone bar: one main button and one round one, so it stays low on a phone.
98. **App bar, the large-title way**: `PageHeader` renders a compact bar that sticks under the ribbon — a 44 px back
    button on sub-screens (an installed app has no browser back button, iOS none at all) and the screen title, which
    fades in once the large title has scrolled under it. Back stays "up" navigation to a fixed parent (`backTo`), not
    history; the Bible now goes up to the library. `scroll-padding-top` keeps focused elements clear of the chrome.
99. **Tab bar behaviour**: a tab stays lit on its sub-screens, and the Bible lights Library (`app/tabs.ts`); tapping
    the current tab at its top level scrolls back to the top; editing forms hide the tab bar on phones (a focused task
    with its own save bar, which moves down to the thumb zone) via the route handle `{ form: true }`. Screen changes
    from the tab bar and back buttons cross-fade with the View Transitions API (ribbon and tab bar stay put; off with
    reduced motion, plain navigation where unsupported). A thin gold line shows while a lazy screen loads. After a
    screen change focus moves to the content unless the new screen placed it (screen readers start on the new screen).
100. **Platform polish**: dialogs are bottom sheets on phones (handle, safe-area padding, slide-up) and centred panels
    from `sm` up; cards answer a press on touch screens. **Install**: the browser's `beforeinstallprompt` is kept at
    startup (its mini-infobar suppressed) and offered as "Install Teleo" in Settings; on iPhone/iPad the two Share-menu
    steps are shown instead; nothing is shown inside the installed app or where installing is impossible. No manifest
    shortcuts: the manifest has one language and would show Polish names to English users (#91–92).


## Language dialogues (owner request, 2026-09-30)

*Superseded by #117 (2026-10-02): the feature moved to its own app, Fluentum.*

101. **Scripted bilingual dialogues; the other language is the one learnt.** No backend and no API keys (spec §0/5), so
    there is no generative partner: eight A1–A2 everyday conversations ship as data (`src/content/dialogues.json`),
    one bilingual script per conversation serving both directions. The interface language is the user's own (#92);
    the language learnt is the other one (`learningLang`) — Polish users learn English, English users learn Polish.
    "The language model follows the language being learnt" means: the recogniser (Web Speech `lang`, Whisper's forced
    language), the matcher's normalisation and the speechSynthesis voice all use the target language (so do the
    on-device check and the privacy notice). Every text is keyed by language, so a third language needs content (and
    matcher support), not a new model.
102. **Word links are inline markup with grammatical roles**, `{word|id}` with ids `s`/`v`/`a`/`o` = subject,
    predicate, adjective, object; a word may carry several ids (Polish puts the subject into the verb ending:
    `{Poproszę|v1,s1}`). Colours follow the role (lapis, crimson, verdigris, violet — tokens `--role-*`, ≥ 4.5:1 on
    the bubbles in both themes), with the underlines of Polish school sentence analysis (subject one line, predicate
    two, adjective wavy, object dashed) as a cue that does not depend on colour. Colour by role rather than one colour
    per pair: the same colours teach the grammar across sentences. Pairs show by pointing (hover with a mouse, tap on
    a touch screen) and in each bubble's word list, which is also the keyboard and screen-reader route, so the words
    themselves are not tab stops. "Adjective" includes predicative ones ("ready", "late"); nominal parts of predicates
    and adverbials stay unlinked. Polish user lines avoid gendered forms (no past tense, no adjectives about the
    speaker), so they fit everyone without the grammatical-form choice of #26.
103. **A dialogue is a hidden text** `dialogue:<target>:<key>` (`source: 'dialogue'`) of the user's lines in the target
    language, played as an ordinary run like a Bible reading (#85): matcher, coverage ladder, XP, streaks, goal, golden
    quarter-hour and first-try credit apply unchanged; the partner's lines come from the script and are not attempts.
    Never listed (`isHiddenText`) and no per-text achievements (a lesson, not a text one repeats; the gallery stays
    about prayers and affirmations). The whole dialogue said is a text repetition (+20 %), a clean run earns the
    session bonus, and English practice on a day of Polish prayers earns `bilingual`. A later script change is synced
    by `replaceSegments` (lines already spoken are archived, #55). Backups accept the new source; an older app version
    refuses such a backup, as with `'bible'`.
104. **One route for every run**: `/play/:runId` hands runs of a dialogue text to the chat player (its own lazy chunk),
    so Today's resume, the summary's "once more" and links need no new logic. After a dialogue the summary offers
    **"Next conversation"** (the next one not finished yet, wrapping round) with home as the round button — the Bible's
    "Next reading" pattern; the scripts load only on that tap.
105. **Turn flow**: the partner "types" (0.75 s of dots), shows the line with its meaning and says it (speechSynthesis
    in the target language, the voice picked as for listen first); only then does the user's bubble appear (line,
    pronunciation, meaning) and, with hands-free on, listening starts — live mode with Web Speech (one recognition per
    turn, stopped the moment the line is accepted), tap mode with Whisper or hands-free off. The microphone is always
    closed while a line is read aloud (the recogniser would accept the synthetic voice, #48). Without speechSynthesis
    the partner's line stays on screen for a reading pause (about three words a second, at least 1.5 s). "Listen
    first" reads the user's line before listening. Rejections, the coverage ladder, empty captures (#53) and
    skip-after-three behave as in the player; leaving pauses the run (resumable the same day) and returns to the list.
106. **Pronunciation is a respelling in the reader's own spelling**, the stressed syllable in capitals — the owner asked
    for "the pronunciation in the user's language", and IPA is unreadable for most learners. English lines for Polish
    readers use Polish orthography (`th` = tongue between the teeth, `ł` for w, `ii`/`uu` long vowels); Polish lines
    for English readers use English spelling (`zh`, `y`, `ee`, `oo`). Written by hand (rule-based respelling of English
    is unreliable) and shown on the current turn only, so the history stays compact; the list screen explains the
    conventions.
107. **Content rules**: numbers written as words (recognisers disagree on digits), US spelling in English user lines
    (the recogniser is en-US), no names the user must say, no cultural traps (floor numbering differs between the US
    and Poland). `dialogues.test.ts` checks the markup, the same link ids in both languages, pronunciations, icons and
    figures, and that the matcher accepts every user line as a recogniser writes it.
108. **Where it lives**: a Library card under the Bible (it lights the Library tab) opens `/dialogues` — title, the title
    in the target language, scene, level, the user's lines and how often it was finished. Not a sixth tab and not on
    Today, which stays as it was.

## Your data: backups that survive the browser (owner request, 2026-10-01)

109. **A "Your data" screen** (`/settings/data`, under the Settings tab) holds everything about the data: what is on this
    device (sentences said, active days, points, own texts), whether the browser protects the storage, backup,
    restore, undo and delete-all (moved here from Settings → Privacy). Settings keeps a short Backup section (last
    backup + link) and a link from Privacy; Today's 30-day reminder (spec §13) opens this screen. Backup was one
    section among many in Settings and storage protection sat under Privacy — the owner did not find them.
110. **Two-step export: create, then save or share.** "Create a backup" builds the file (all tables in one read and,
    with a password, the encryption); then "Download the file" and — where `canShare({ files })` says so — "Save to
    the cloud or send", the system share sheet that reaches Files, iCloud Drive, Google Drive, e-mail and messengers,
    i.e. somewhere the browser's storage cannot take with it. Each is a fresh tap: iOS refuses `navigator.share` after
    slow async work. On iPhone/iPad the share sheet is the main button (a download in an installed app may only open a
    preview). The backup counts as made (`lastBackupAt`) after a download or a completed share, not a cancelled one.
    Changing the password options discards the prepared file. No File System Access picker (desktop Chromium only).
111. **Optional password protection** (off by default): AES-256-GCM, key from PBKDF2-SHA-256 with 600,000 iterations
    (OWASP 2023), a random 16-byte salt and 12-byte nonce per file, Web Crypto only (no dependency, nothing sent). The
    password is NFC-normalised; the readable header (app, format, export date, app version) is bound to the ciphertext
    as additional authenticated data. A file's envelope is checked before any work: known algorithms, salt/nonce
    sizes, 1–10,000,000 iterations (a crafted file must not freeze the app). At least 8 characters, typed twice, with
    a plain warning that a lost password cannot be recovered. Reason: religious practice is special-category data
    (GDPR art. 9) and backups are meant to leave the device — into cloud drives and mailboxes.
112. **Restore shows what it will do**: a protected file asks for its password first (a wrong password and a modified
    file are the same GCM failure, reported as one message); then the file's date and app version and its contents
    next to this device's (sentences, active days, points, last active day, own texts, achievements, Bible readings),
    with a warning when the file ends earlier or holds less progress — the common mistake of restoring last month's
    file. Errors are worded per cause (not a Teleo file / damaged / from a newer version: update first / wrong
    password) instead of raw codes.
113. **A restore can be undone — by switching, never by discarding**: in the same transaction that replaces the data,
    the data it replaces is kept as the restore point (Dexie v3, new table `restorePoints`, one row, only when it holds
    any progress — a fresh install has nothing to keep). "Undo the restore" *exchanges* it with the data in place:
    whatever was done since the restore (days of practice) becomes the restore point in turn and is offered as "Back to
    the restored backup", so no switch loses anything (an undo that simply reinstated the old copy would silently drop
    weeks of later progress — found in review). A failed import writes nothing; a later import replaces the point;
    delete-all clears it; it is never exported (not in `ALL_TABLES`). Replace + switch instead of merging two
    histories: day aggregates, streaks, text repetitions and the XP ledger would double count.
114. **The file format stays schema 1**: plain backups gain an optional `appVersion` (shown before a restore; older
    versions ignore it). A protected file is the same header with `encrypted` instead of `data` — an older version
    reports it as damaged rather than misreading it. Protected files are named `…-protected.json`.
115. **Storage status**: whether the browser promised persistence (`navigator.storage.persisted()`), the space Teleo
    uses (`estimate()`, including the cached app, Bible books and speech models), and "Ask to protect the data" when it
    is not persisted — with the honest reason backups matter even when it is (a new phone, a cleared browser) and the
    Safari caveat (site data of a site not added to the Home Screen can be cleared after 7 days without a visit).
116. **Not done**: merging a backup into existing data (see #113); automatic backups to a chosen folder (File System
    Access, desktop Chromium only); opening backup files with Teleo (file handlers / share target, Chromium only). The
    backup reminder stays every 30 days (spec §13); the screen suggests a weekly habit.

## Language dialogues move to their own app (owner request, 2026-10-02)

117. **The language dialogues leave Teleo for a separate app, Fluentum.** Teleo stays about prayers, affirmations and
    memorising sentences; learning a language is another purpose with its own audience, and it grows better on its
    own. Everything of the feature is removed — the `/dialogues` screen and route, the Library card, the chat player
    and its dispatch in `/play/:runId`, the summary's "Next conversation", the scripts, the role colours and chat
    styles, their strings and the seven icons added for them. Hidden texts are Bible readings only again (never
    listed, no per-text achievements, #85). Supersedes #101–#108, which stay above as history.
118. **Schema v4 deletes what the dialogues left on the device; the progress earned with them stays.** The upgrade
    removes texts with `source: 'dialogue'`, their segments, text stats, per-text achievements and — unlike #28 —
    their session runs (nothing in Teleo can show them any more, and a run whose text is gone cannot be resumed, so
    Today must not offer it). Attempts, daily stats and the XP ledger are kept — points, daily goals and streak days
    are not taken back, the same rule as deleting a user text (#28), so attempts may name a text or run that is gone.
    Older backups still restore: the validator keeps accepting `source: 'dialogue'`, and the one path that writes a
    backup into the tables (`replaceAll`, used by import and by switching to a restore point) drops the same rows
    first — so neither an old file nor a restore point kept before the upgrade brings them back (such a point keeps
    them until it is used; its summary is unaffected, dialogue texts never counted as own texts). Which rows belong to
    retired dialogues is decided once, in `src/domain/backup/retired.ts` (pure, unit-tested), and used by both. The
    backup format stays schema 1.

## Daily tasks, session history, reminders, the support link by language (owner request, 2026-10-05)

119. **The support link follows the interface language.** The Polish interface links to buycoffee.to/uriel, the
    English one to buymeacoffee.com/atd_uriel (`src/components/support/links.ts`, used by the ribbon, the window and
    the privacy page). The interface language is detected from the browser at first start (Polish when preferred,
    English otherwise) and already decides which texts are listed — so a Polish speaker gets Polish texts and the
    Polish link, everybody else the English pair; Settings can change it, and the link follows.
120. **Daily tasks** (`tasks`, `taskLog`, schema v5): any text can be a task — said N times a day (1–10) for D days
    (1–365) from a start day. Counting is by full repetition: inside `recordAttempt`'s transaction a completed
    full-text block logs one row for every active task of that text covering the day, so any session counts, not
    only one started from Today's "Say it" (which runs the remaining repetitions and carries `taskId`). Progress is
    derived from the log per day, capped at the day's target, never stored. Deleting a user text deletes its tasks
    and their log (#28 extended). Not done on purpose: task points and achievements (the text's repetition rewards
    already pay; a bonus would pay twice) and per-task reminder hours (the fixed hours serve every task, the calendar
    event names each). Tasks are the user's own commitments, so they are listed whatever the interface
    language (unlike texts and sessions under the one-language rule) — the badge and the reminders count them the same
    way; the editor keeps a task's text in its picker even when the language no longer lists it. Changing a task's
    text empties its log (what was said was the old text).
121. **Session history** (`/progress/history`): every run on record, newest first and grouped by day — what it was
    about (its texts link to the library or the Bible, a task badge to the tasks) and what was done (lines said of
    all, skips, first-try rate, points, minutes until the end or the last activity), with sessions and minutes for
    the last 7 and 30 days and all time. A row is derived from the run row (`src/domain/session/history.ts`); nothing
    new is written, so every session since v1.0 is already there. Minutes are wall-clock from the start to the end or
    the last activity, so a run paused and resumed later counts its pause; a summary opened later shows that run's
    numbers but not today's level banner or the tasks' standing.
122. **Reminders without a server.** Web Push needs a push service and a backend to drive it (spec §0, §12), so:
    (a) fixed reminder hours — one to three, default 07:00 · 13:00 · 21:00 — replace the single `reminderTime`,
    which old settings rows and backups still provide (`appSettingsFrom`); (b) the calendar file holds one daily
    event per hour and one bounded event per current task (`RRULE:FREQ=DAILY;UNTIL=<last day>`, at the first hour)
    — the one reminder that always rings, on every platform; (c) device notifications, off by default and asking
    for permission: while the app is open a notification at each hour when nothing was said yet or a task is still
    due (`ReminderEffects`), the app icon's badge counts the task repetitions left today, and on Chrome Android with
    the app installed a periodic background sync lets the service worker check now and then and show one
    notification a day once an hour has passed. iOS has no periodic sync and only Web Push in the background, so the
    Settings copy says plainly what each platform does. The service worker is now our own file (`src/sw.ts`,
    vite-plugin-pwa `injectManifest`) with the precache, navigation fallback and runtime caches it had; it opens the
    database in Dexie's dynamic mode through `src/db/name.ts` (never the schema: it must never upgrade or create
    anything) and keeps the day it last notified in Cache Storage, so it writes nothing to the database. Notification
    copy lives in `src/domain/reminders/nudge.ts`, not in the i18n files — the worker carries no i18next.

## Long sentences in the player (owner request, 2026-10-06)

123. **A long sentence is finished before it is judged** (refines #40–#42). Bible segments run to 40 words (median 21 in
    the KJV), and two live-mode rules cut them short. (a) *Restart detection* fired on the sentence's first word alone once
    any word had been misheard, so the next "And" / "A" inside the verse rejected the try mid-sentence — on real verses
    with one misheard word, 56 % of KJV and 27 % of PBG segments. A restart now has to open with the sentence's first
    three words (fewer for a shorter sentence) and must not sit where the text repeats its own opening ("and to every
    beast…, and to every fowl…"); the same sweep finds no premature rejection left. Words before a clean start that hold
    nothing of the sentence (an "okay", a word to someone else) are dropped instead of costing a failed try (#53 in
    spirit). (b) *Every 1.5 s pause settled the sentence.* A short pause now settles it only when the speaker reached the
    end (fewer than two words left after the last one heard, or about as many words said as the sentence has) or what
    was said already passes; in the middle of a sentence the tracker answers `holding` and the player waits 2.5 s more
    (`MID_SENTENCE_HOLD_MS`) — any new word cancels the wait. It applies to every sentence: in memory mode recalling the
    next words is the same pause. Tap mode has no live transcript to tell, so its utterance silence grows with the
    sentence instead: 1.5 s up to 10 words, +60 ms per word, at most 3 s (`utteranceSilenceMs`, Web Speech and Whisper).
124. **The player is a fixed-viewport screen; the verdict is drawn on the sentence.** The page used to grow with the
    content under a `sticky` footer: after a failed try the sentence appeared twice (stage and diff card), the Guardian
    and the card landed under the controls, and phones with collapsing browser bars pushed the microphone below the
    fold. Now the player is a `100dvh` column — header, a scrolling middle, the controls — so the microphone never moves.
    The diff is drawn on the stage sentence (same colours, legend under it) until a word of the next try is heard; a
    compact strip docked above the microphone carries the message, the next rung and "How do we check?", plus the
    Guardian and his line where the screen is at least 740 px tall (`tall:` variant). Speech errors and the offline
    notice sit in the same dock. Sentences over 24 words are set one size step smaller (`.scripture-long`); a new
    sentence starts at the top of the middle, a verdict scrolls the sentence's first line into view, and while a long
    verse is read aloud the middle follows the words heard so nobody scrolls mid-sentence.

## Prayer library and filters by need (owner request, 2026-10-08)

Design: [superpowers/specs/2026-10-08-prayer-library-needs-design.md](superpowers/specs/2026-10-08-prayer-library-needs-design.md).

125. **Texts say what they are prayed for; the library filters by need.** A language-independent taxonomy of nine areas
    of life and 43 needs (`src/domain/text/needs.ts`); labels live in i18n (`needs.areas.*`, `needs.items.*`), so one
    classification serves both languages. A text row carries an optional `needs: string[]` — main need first, no index,
    no schema version (the library filters in memory, as before); every builtin has one to three needs and every need
    is used (content test). Ids the app does not know are ignored when read (`needsOf`), so backups accept any strings
    and a newer backup still restores. The library asks *What do you pray for?*: area chips with counts, then the needs
    of the chosen area; counts follow every other filter, and only areas/needs with something to show appear. A card
    names its main need; a text page lists its needs as links (`/library?need=…`). All library filters live in the URL
    (`src/domain/text/libraryFilter.ts`, replacing component state, updates replace the history entry), and a card
    passes that URL in the link state, so the back arrow returns to the same filtered list. The editor offers the
    same needs (optional, in the order chosen); a copy keeps them. Search covers titles, words and tags.
126. **The prayer library ships as two lazy chunks, in both languages.** 133 prayers of a contemporary preacher
    (`src/content/prayers/en.json`, given; `pl.json`, translated sentence for sentence — same count and order, held by
    a test — with a fixed glossary and m/f/n forms where the speaker's gender shows, #26). Every text was tagged
    with the preacher's name (shown on the text page, searchable; removed by #134); the per-sentence sermon trace is
    not shipped. These are the first builtins that are neither public domain nor written for the project — an
    exception to the content rule of spec §13 made at the owner's request, with texts the owner supplied. Bundling ~0.6 MB of JSON would double the start-up script for data read once per content
    version, so `loadBuiltinTexts()` imports them dynamically — only seeding and the grammatical form need them; the
    chunks are still precached, so the library works offline from the first launch. Gendered sentences are stored
    inline as `{m,f,n}` and expanded on load (`expandLibraryText`), half the size of three full lists. `SEED_VERSION` 3
    adds them visible under the content focus; a change of focus walks the seeded rows instead of the bundled list.
    **The app does not wait for the library:** start-up awaits `seedCore` (core texts + sessions, as before), and
    `seedLibraryInBackground` writes the ~7,000 library sentences 2 s later, 20 texts per transaction with 150 ms
    between them, the interface language first — written in one go they kept Firefox and WebKit from showing the first
    screen for seconds, and back-to-back chunks starved the screens' sequential queries. Each chunk reads the focus and
    grammatical form inside its transaction, so choices made in onboarding meanwhile apply; `applyGrammaticalForm`
    touches only texts that exist and change. The version is marked only when the whole library is in (an interrupted
    run starts over on the next launch). `<html data-library="loading|ready">` reports it; e2e tests wait for `ready`
    after onboarding instead of racing the writes. Seeding reads texts and segments once per transaction (no query per
    text), and `replaceSegments` writes only new or moved segments.

## Guided tour and mobile-first polish (owner request, 2026-10-08)

127. **After the setup, a guided tour the app performs** (after the one in the owner's *Your Events*). The setup wizard
    configures Teleo but never showed how to use it. Now Today invites once — *Shall I show you around?* — with
    *Show me* / *Not now* (a sheet on phones); a walkthrough nobody agreed to is the most skipped pattern, so it is an
    invitation, and declining counts as seen. The tour is a story, not captions: the screen is dimmed, one control is
    lit (`data-tour` attributes, so screens carry no tour logic), and the app walks — Start, the day's goal, the
    library opened on *peace of heart* through its URL (#125), the first prayer listed, *Say it now*, *From memory*,
    *Set as daily task*, the Sessions and Progress tabs, back to Start. The panel docks to the screen edge away from
    the lit control instead of floating beside it: on a 390 px phone a beside-the-control tooltip has nowhere to go,
    a sheet always has. Forward-only (steps navigate, with `replace`, so the back button does not walk the tour);
    Skip, the close button and Escape end it at any step; focus stays in the panel, the step count is announced,
    reduced motion drops the light's transition. Steps showing a text are left out up front when no visible text of
    the language has the need (e.g. *own texts* only); an anchor that never appears is skipped after ~3 s.
    `meta.tourVersion` holds the version taken or declined — per install, like the seed version; bumping
    `TOUR_VERSION` re-offers a redesigned tour. Settings → *Show me around* replays it. Script and rules are pure
    (`src/domain/tour/tour.ts`), the host and overlay live in `src/components/tour/`, mounted in the tab layout so the
    tour survives its own navigations. e2e tests decline the invitation in `finishOnboarding`; `tour.spec.ts` walks it.
128. **Mobile first, from a UX audit at 390 px in both languages and themes** (owner request: "easy to use and
    follow"). What changed, and why:
    - *Library* — with ~140 texts per language the alphabetical list buried the classic prayers (Ojcze nasz at #92).
      Unfiltered it now opens with **Start here** (own texts, texts said before, texts of visible sessions), then all
      texts; under a need, texts *mainly* for it come first (`needRank`). Type, source and hidden moved into a
      **Filters** sheet, the Bible became a compact link, so results start on the first screen. Chip rows scroll
      without scrollbars and fade at the edge; the result count is a `role="status"` instead of a live region
      around the whole list.
    - *Text page* — the text right under *Say it now / From memory / Set as daily task*; statistics and achievements
      fold into *Your progress with this text*; copy/edit, hide and delete live in a **More** sheet. "Hide text"
      became "Hide from the library" (next to "From memory" it read like hiding the words) and offers Undo.
    - *Today* — Start prefers an unfinished run, then **a task still due today**, then the session; day 0 shows no
      points bar or golden quarter-hour. *Progress* before the first session: the garden and one invitation.
      Tasks follow the interface language like texts (#92). Untouched runs are not history.
    - *Onboarding* — a PL/EN choice on the welcome step; the English mic phrase is "Good morning"; focus cards are a
      radio group with one lit choice; the goal step keeps presets only; "Skip setup".
    - *Everywhere* — 44 px touch targets (an invisible `::before` extension keeps small buttons' look); the interface
      says *sentence*, never *segment*; session cards keep Start and From memory, the rest in a More sheet; the
      support window appears on the five main screens only (not under a text, a reading or the Data screen).
    - Not changed on purpose: the sticky support strip (the owner's choice; making it scroll away touches the
      safe-area offsets of the app bar and needs a device check), Settings' engine control, the player layout.
    e2e guards: no main screen may be wider than the phone (`smoke.spec.ts`).

## One text's history (owner request, 2026-10-09)

129. **Every time a text was said, on its own page.** The session history (#119–#122) lists sessions; a person asked
    to see "each prayer" there. Rather than a second log, the history screen takes `?text=<id>`
    (`/progress/history?text=…`): only runs in which that text was *said* — at least one of its sentences answered
    or skipped, not merely planned (a rosary left after the Our Father does not count for the Hail Mary) — with the
    row's sentence counts and the totals limited to that text's sentences. The text page links to it (*History of
    this text*) under its folded progress. Pure rules in `src/domain/session/history.ts` (`saidText`,
    `runHistoryRow(run, textId)`), the filter in `useHistory`; nothing new is stored.

## Finding a prayer for a specific need (owner request, 2026-10-27)

The owner sent the 133 prayers of #126 again (texts, by-area document, sermon trace) asking to add
all of them without duplicates and to make them findable by topic. All 133 were already in, EN and PL, sentence for
sentence identical to the file (#126). Checked for duplicates: none — the closest pairs share at most 29 % of their
sentences word for word (≈46 % allowing small wording changes: *Cancelling Words I Spoke over My Finances* vs
*Breaking Self-Curses*, the marriage vs the single spirit-spouse prayer), each with its own focus, so all stay. Four
prayers repeat one sentence on purpose (*Father, I choose to forgive.* twice); kept as given. The work went into
findability instead.

130. **Search ranks, takes words in any order, and knows what a text is for.** `src/domain/text/librarySearch.ts`
    (pure, tested): every word of the query must *start* a word of the text (no matches in the middle of words), in
    any order; the title weighs 8, the names of the text's needs and their areas in the interface language 4, tags 2,
    the words 1 (a little more for a word said up to three times). A word of five letters or more is also tried one
    letter shorter, of seven or more two shorter (never under four), at half weight — so one Polish form finds
    another (*długi* → *długów*, *dziecko* → *dzieci*) while an exact form still wins; true homonyms stay (*długi* is
    also *long*). While searching, results come best first (title order among equals); otherwise the need order of
    #128 holds. The library and the session text picker share one index builder (`textSearchIndex` in
    `src/i18n/dynamic.ts`); the placeholder now shows examples (*Search: fear, debt, sleep…*). Fuzzy matching was
    rejected: on prayer words it found too much that is not meant.
    - **Two needs split out of *Spiritual warfare*** (19 prayers, the largest bucket): *Witchcraft & evil altars*
      (`witchcraft`, 5 prayers) and *Spirit spouses & soul ties* (`spiritSpouse`, 3) in *Deliverance & protection* —
      the two topics of this library a person most often comes for by name. `warfare` keeps oppression, strongholds,
      territorial spirits and the like. 45 needs now; `SEED_VERSION` 4 carries the new needs to existing installs
      (the re-seed writes only rows and moved sentences, #126).
    - **A text page offers *More for this need*:** up to four listed texts, taking turns over the text's needs — the
      best one for its main need, then for its second, then the next of each — each queue mainly-for first, then by
      title (`relatedTexts` in `needs.ts`). So the marriage prayer against spirit spouses leads both to marriage
      prayers and to the other spirit-spouse prayer. The links keep the way back to the list the first text came from.
    - A content test now holds the library free of duplicates: one title per language, and no two texts sharing half
      their sentences.

## Speech on Android (owner report, 2026-10-27)

131. **Cumulative recognition results are collapsed on Android too.** Owner report: live mode repeated what was said
    and kept showing errors on sentences said correctly, never moving on. Cause: the Chrome-family recognisers on
    Android (Chrome, Samsung Internet, Brave) report one utterance cumulatively in continuous mode — a new, often
    already final, result for every growth step (*Jestem*, *Jestem spokojny*, *Jestem spokojny i pewny*), sometimes
    a shorter or revised copy late — and only WebKit's were collapsed, so the transcript read *Jestem Jestem spokojny
    Jestem spokojny i pewny*: extra words for the sentence, and for the one after it. Now `reportsCumulativeResults`
    (user agent: WebKit, iOS or Android) switches on `collapseCumulative` (`src/domain/speech/transcript.ts`), which
    compares words without case or punctuation: a result that grows the one before, or repeats it with at most its
    last quarter revised (and never shorter), replaces it; one that repeats or shortens it is dropped. Chrome on
    Android with *Desktop site* on hides Android from the user agent, so the engine also learns it from the results:
    three results in a row, each growing the one before (`showsGrowth`) — a speaker who starts again makes one such
    step, a cumulative recogniser one per word. Desktop Chrome, Edge and Opera keep their results as they come
    (two identical results there are a genuine repetition). Trade-off on cumulative recognisers: a phrase said twice
    in one take without a pause can count once — it never invents or loses a new word.

## Prayers for tearing down strongholds (owner request, 2026-10-27)

132. **A Polish teaching series on strongholds joins the library, with a note read before praying.** 29 prayers in
    both languages (`*.stronghold-*`): two to start with, built from the method of parts 4 and 1, then one for each of
    the 27 parts but part 4 (whose method they are), as rewritten in the owner's write-up to pray for oneself, with its
    six changes that keep every prayer within Scripture. Tags with the teacher's name and the series title (searchable; replaced by #134).
    - **Parts 14, 16, 17 and 21 came later, from the transcripts** the owner then sent (manipulation, pessimism, fears,
      humanism), written the same way: Polish first-hand, English from it, the same six changes. Part 14's opening
      reading (*You shall not steal*, read as taking a person captive) gives way to the verse its prayer stands on
      (2 Corinthians 2:11, which the recording attributes to Jesus; the note says it is Paul's). Where a recording is unclear (the
      end of part 16, much of part 21) the note says the prayer is completed or pieced together from what can be heard.
    - **Nothing to fill in while speaking.** The write-up's brackets (*[name it]*, *[names]*) cannot be checked by ear,
      so the sentences say it in general (*I name it before You: this is a stronghold in my life.*) and the note tells
      the reader to name it in their own words or to make a copy and write the names in. Scripture references
      (digits) leave the spoken text for the note; the verses themselves stay. A content test forbids brackets in
      sentences.
    - **A note on builtin texts** (`note` on the definition and the row, optional in backups): shown on the text page
      as *Before you pray* / *Zanim zaczniesz*, before the text, never spoken. For this series it holds the opening
      verse (English as in the write-up; Polish from the Gdańsk Bible already shipped for the Bible challenge, Polish
      Psalm numbering), where the prayer comes from and that the method prayer comes first, the write-up's caution for
      that part, what *curse* means here (stopping a pattern's growth, never aimed at a person), and that prayer goes
      alongside medical, psychological and pastoral help — with crisis numbers where the part touches self-harm or
      depression (method, part 5, part 13). A personal copy keeps the note (it is what makes copying the method prayer
      safe), and editing the copy keeps it.
    - **A new need, *Strongholds & bad patterns* / *Warownie i złe wzorce*** (`strongholds`, deliverance, after
      `warfare`): every prayer of the series carries it; the main need stays the issue itself where one fits well
      (rejection and humiliation → *Rejection & shame*, compulsions → *Fear & anxiety*, atheism → *Faith*, addiction →
      *Addiction*). The #126 prayer *Pulling Down Strongholds* moves to it too. 46 needs; `SEED_VERSION` 6.

## Gentle checking, points that follow accuracy (owner request, 2026-10-29)

133. **Two ways of checking; gentle (60 %) is the default, and the points follow the words said.** A setting
    *How we check* (`checking`, Settings → Speech): **gentle** — every try of a sentence needs 60 % of its words — and
    **strict**, the coverage ladder as it was (90 → 80 → 70 %, #93). Installs that never chose get gentle
    (`DEFAULT_SETTINGS`; optional in backups). `CHECKING_LADDERS` / `coverageNeeded(failedTries, checking)` in the matcher.
    Words added to the text still fail a try in both ways: gentle forgives words left out, not words put in.
    - **Points = share of the sentence said.** A sentence's XP is multiplied by its coverage (`segmentXp(…, accuracy)`):
      every word earns the full points, 60 % of the words 60 % of them; the text bonus (20 % of its sentences' XP)
      follows. The player shows the share next to the points (*+7 XP · 71% of the words*) whenever it is below 100 %.
    - **A first try counts from 90 %** (`isCleanFirstTry`, `FIRST_TRY_COVERAGE`): the first-try bonus, combos, perfect
      runs and sessions and the first-try achievements keep meaning what they meant under the old rule, so gentle
      checking passes sentences without making perfection cheaper. Strict checking is unchanged by it.
    - **Live mode below 90 % waits until the speaker is done** (`liveTracker`, `SURE_COVERAGE`): a passing prefix said
      this fully is taken at once as before; below it the sentence is taken once the words that follow are not its own,
      or at the pause — so a sentence that says its opening again (*Lord, have mercy. Christ, have mercy. Lord, have
      mercy.*) is not cut short at 60 %. Likewise a short pause in the middle of a sentence holds a pass below 90 %
      (#123 settled any pass at once): at 60 % a breath after most of a long verse would otherwise pass it and spill the
      rest into the next one. On the strict lower rungs this delays an imperfect pass to the pause or the next words.

134. **No preacher or teaching series is named in the prayers.** Owner request: keys, titles, tags and notes name no
    person. The author tags are gone; the stronghold prayers keep a neutral series tag (*Series on strongholds* /
    *Cykl o warowniach*), and their notes say *a teaching series on strongholds*, *this part* or *the original prayer*
    where they named the teacher or the series or said *he* / *his*. Biblical names in the prayers stay.
    - **The #126 prayers move to `<lang>.life-<slug>`** (the old prefix is in `renamed.ts`). A builtin id is kept in
      most tables — the text, its segments, attempts and stats, per-text achievement keys, run plans, templates, tasks,
      the XP ledger's `refId` — so `withRenamedKeys` (`src/domain/backup/renamed.ts`) renames it in every string of a row:
      the Dexie v6 upgrade on the device (rows whose primary key changes are deleted and written again) and every
      restore (older backups and restore points, beside `withoutRetiredRows`). Links saved with an old key no longer
      open the text.
    - A content test fails when a key, title, tag, note or sentence names them again; `SEED_VERSION` 8 carries the new
      tags and notes to existing installs. README, CHANGELOG and the library design spec no longer name them.

## No Hail Mary; a larger support ribbon (owner request, 2026-11-02)

135. **The Hail Mary and the rosary decades leave the content.** Owner request: the prayer is removed in both languages
    (`pl.zdrowas-maryjo`, `en.hail-mary`), and with it the two sessions that were built on it
    (`pl.dziesiatka-rozanca`, `en.decade-of-the-rosary`) — the owner chose no replacement session. Our Father, Glory Be
    and the Guardian Angel prayer stay, without the `rosary` / `różaniec` tag (`SEED_VERSION` 9).
    - **Rows on a device and in backups** follow #118: the retired keys live in `src/domain/backup/retired.ts`
      (`RETIRED_BUILTIN_TEXTS`, `RETIRED_BUILTIN_SESSIONS`; `isRetiredText` now also matches them). The Dexie v7 upgrade
      and every restore delete the texts, their segments, stats, per-text achievements, daily tasks (with their log),
      the two builtin sessions, single-text runs and the *unfinished* session runs holding the prayer (they could not
      be resumed); finished session runs stay in the history. User sessions lose the prayer's items, as when a text is
      deleted (#28). Attempts, daily stats and the XP ledger stay.
    - **Polish has no builtin prayer session now.** `defaultPinnedSessionKey` falls back to the affirmations of the
      language when the focus is *both*; with *prayers* alone nothing is pinned and Start offers the session of the day.
      Installs that had the decade pinned lose the pin and fall back the same way (§8.2: resume → last used → pinned →
      daily). Copy that gave the decade as the example of a session now names other prayers.

136. **The support ribbon is 1.5× larger** (supersedes the 36 px of #95): `--strip-h` 3.375 rem (54 px), 1.2 rem
    text, 24 px coffee icon. Everything sticky below it follows `--chrome-top`.

## The library prayers checked again against the recordings (owner request, 2026-11-12)

137. **Every sentence of the 133 `*.life-*` prayers is checked again against what was said** — an owner-supplied update
    of `src/content/prayers/{en,pl}.json`; the per-sentence trace, now with the words heard and a note on each change,
    stays outside the repository as in #126. Words the first version had cut are restored and words it had added are
    dropped; sentences are split or joined where the recording is; 420 sentences that were not the preacher's own
    words are replaced by ones that are, and 29 that no recording holds are dropped. 3,481 → 3,508 sentences per
    language (60 prayers change length); keys, English titles, needs and the 29 `*.stronghold-*` prayers are unchanged.
    - **The Polish translation follows sentence for sentence** (content test). m/f/n forms in 108 prayers instead of
      78 (#26); six Polish titles are reworded.
    - **„W imię Jezusa”, not „w imieniu Jezusa”** (owner's choice): in Polish one prays *w imię* — calling on the
      name — while *w imieniu* means on someone's behalf. So *in the name of Jesus / of the Lord Jesus / of your Son*
      is *w imię …*, as before this update (the update's draft had *w imieniu* throughout, 672 sentences); *w imieniu*
      stays only where the English says *on behalf of* (*w moim imieniu*, *w imieniu mojego rodu*). *W potężnym imieniu
      Jezusa* stays (#126). The stronghold series keeps its own *w imieniu Jezusa*: its Polish is first-hand (#132).
    - **`SEED_VERSION` 11** (10 held the draft) re-seeds the library: `replaceSegments` keeps unchanged sentences with
      their ids and history, archives changed ones that were said or are in an unfinished run, and leaves text stats,
      points and streaks alone.

## Orthodox prayer book (owner request, 2026-11-12)

138. **An Orthodox prayer book joins the library in both languages** (`*.orthodox-*`, a third pair of lazy chunks,
    `src/content/prayers/orthodox/{en,pl}.json`, loaded with the rest of the library, #126). 143 prayers from the
    owner's index of an Orthodox prayer book, which has the Polish texts only — 15 as in a Polish prayer book, 14 found
    only in Polish, 114 translated into Polish from English prayer books: fixed prayers and formulas, morning and evening
    prayers, at meals, psalms (Septuagint numbering), hymns, to the Theotokos, to the guardian angel and the saints,
    before and after Holy Communion, in church, in sickness, in trouble, for work, study and travel, repentance and
    fasting, for the Church and one's neighbours, for the departed. Tagged *Modlitewnik prawosławny* / *Orthodox prayer
    book*; needs as for every builtin (#125). The prayers to the Theotokos are the Orthodox ones (*Bogurodzico Dziewico,
    raduj się*), not the Hail Mary of #135.
    - **The English is a translation made for this project from the Polish, sentence for sentence** (the index gave
      English titles only). Short liturgical formulas keep their usual English wording (*Lord, have mercy*, *now and
      forever and to the ages of ages*); the psalms follow the Polish (Septuagint) with familiar KJV phrasing where it fits.
    - **Speakable sentences** (spec §7.2): the Polish text is split at sentence ends, and a sentence over 28 words at a
      semicolon, colon or comma near its middle, so that the English stays within 40 words. Rubrics in parentheses
      (*trzy razy*, *pokłon*), the headings inside the canon and the name placeholders *N.* leave the spoken text; the
      note says how a prayer is said and that a name can be written into a copy (#132). Prayers for another person keep
      the prayer book's masculine form (*Twego sługę*) and the note gives the feminine one; the speaker's own forms stay
      as printed — no m/f/n variants for liturgical texts (#26).
    - **Titles that clash** with a core or library text get a qualifier (*Ojcze nasz (wersja prawosławna)*, *Chwała Ojcu
      (wersja prawosławna)*, *O pokój na świecie*). Where a hymn also stands inside a longer text (*Czcigodniejszą od
      Cherubinów* in *Zaprawdę godne jest*, *Chwała na wysokościach Bogu* in the doxology, the *Glory to the Father* lines
      of short troparia), the longer text joins those lines to their neighbours, so that no two texts share half their
      sentences (#130).
    - `SEED_VERSION` 12. *Sleep & nightmares* gains two prayers (before sleep, Antiochos's evening prayer), so the e2e
      tests count four; e2e locators for *Ojcze nasz* and *Chwała Ojcu* match the start of a card's name, because the
      Orthodox versions (and a card's preview) share those words.

## Full prayers for each stronghold (owner request, 2026-11-12)

139. **Each of the 24 prayers for one stronghold becomes a full prayer** (parts 2 and 5–27 of the series, #132): from
    4–19 sentences to 20–29 (166 → 513 per language). Each takes its stronghold through the method of part 4 — the
    fruit and the root the part describes, confession, driving out every evil spirit connected with this stronghold,
    cursing fruit and root, healing, forgiveness, the truth to confess every day, not giving up, help — so it can be
    prayed on its own. The part's closing prayer stays inside it sentence for sentence, so `replaceSegments` keeps those
    sentences with their ids and history.
    - **Spirits in general, never by name** (owner's choice): the prayers say *every evil spirit connected with this
      stronghold* / *każdego złego ducha związanego z tą warownią*; the series' lists of demons stay out.
    - **Parts 14, 16, 17 and 21 are expanded from what the library already had** (owner's choice): their short closing
      prayer and their note, since no full transcript was at hand (part 21's recording is garbled). Their note says so.
    - **Notes:** the *from part N* paragraph now says the prayer is full and can be prayed on its own; rejection,
      compulsions, dependence and lies gain the paragraph on what *curse* means. The method prayer's note now says it
      is for a stronghold without a prayer of its own. Cautions and crisis numbers are unchanged; the compulsions prayer
      itself says to pray it once (OCD), and the instability prayer says to tell someone about thoughts of self-harm.
    - **Both languages written together, sentence for sentence**; the Polish keeps *w imieniu Jezusa* (#137). New
      first-person Polish sentences use the present tense or *będę* + infinitive where they can, so only 6 of the 347
      need m/f/n forms (#26). Keys, titles, needs and tags are unchanged; the highest sentence overlap between two texts
      is 20% (#130). `SEED_VERSION` 13.

## Home-screen install offer (owner request, 2026-11-12)

140. **Teleo offers itself for the home screen on phones and tablets** (replaces the Settings-only offer of #100):
    `src/domain/install/platform.ts` decides from the user agent and the captured `beforeinstallprompt` how a device
    installs — one tap (`native`), Safari's steps (`menu` layout from Safari 26, where Share sits behind ⋯ next to
    the address bar; `toolbar` before), Chrome on iPhone, other iPhone browsers, the ⋮ menu on Android without one-tap
    install, an app's built-in browser, or nothing (desktop without one-tap, the installed app). One `InstallGuide`
    shows it in the sheet, in Settings (desktop too, as before) and behind an *Install* chip next to Today's avatar
    (phones, until installed).
    - **When it opens by itself** (`shouldOfferInstall`, `src/domain/install/offer.ts`): on the summary of a session
      that just ended (not when opened from the history), 1.5 s in — the first finished session is the moment Teleo
      has shown what it is for. "Not now", closing the sheet or turning down the browser's own dialog counts in
      `meta.installOffer`; it comes back on a summary at least 7 days later and never after the third. Read from the
      database when deciding, so the count is current. Per install like `tourVersion`; it travels in backups.
    - **In-app browsers** (Instagram, Facebook, Messenger, TikTok, Snapchat, LinkedIn, LINE, WeChat, the Google app,
      any Android WebView): they cannot install, and nothing done there reaches Safari or Chrome, so they hear it on
      Today right after the setup — once the tour's invitation is answered — not after a session. Android gets *Open
      in Chrome* (an `intent://` link with the plain link as fallback); every in-app browser gets *Copy link*. The
      `x-safari-https://` jump out of Facebook has one source and was not tested, so it is not used.
    - **Drawn, not described**: each step shows the button or menu row to tap (gold-ringed mocks, Phosphor `dots-three`,
      `dots-three-vertical`, `export`, `plus-square`), and an arrow bounces toward Safari's toolbar or the browser's
      menu (it stays put with reduced motion). "Looks different?" switches between the two Safari layouts, in case the
      version misleads (an iPad, a moved address bar). Polish labels quote only what the system says for sure
      (*Udostępnij*, *Do ekranu początkowego*, *Dodaj*, *Zainstaluj aplikację*); the *Open as Web App* switch is
      described, not quoted.
    - The owner has tested live speech in the installed app on an iPhone, so iPhones are invited like everyone else.
    - e2e: `declineTour` also switches the offer off (`setInstallOffer`, a direct write); `e2e/install.spec.ts` runs
      on the phone projects only.

## A prayer for the weapons of spiritual warfare (owner request, 2026-12-03)

141. **The owner's own prayer for the weapons of spiritual warfare joins the library in both languages**
    (`*.weapons-of-warfare`, *Equip Me for Spiritual Warfare* / *Uzbrój mnie do walki duchowej*, 28 sentences each,
    appended to `src/content/prayers/{en,pl}.json`). It belongs to no series, so its key has no series prefix and it
    carries no tag. Needs *Spiritual warfare*, *Enemies*, *Protection* — not *Generational curses*: it reaches the
    owner's bloodline as people to protect, not as curses to break.
    - **Kept as the owner wrote it, with only the edits speech checking needs.** Verse numbers and a footnote mark leave
      the spoken text; the references (Ephesians 6:12 and 2 Corinthians 10:3-6, in the translations the owner quoted,
      and Psalm 103:20 behind the line on the angels) go to the note (#132), with the hint to name the people it covers.
      *3 days* is *three days*; the list of one- and two-word sentences (*My spouse. My children. …*) becomes one
      sentence (3-word minimum, spec §7.2); the 40-word sentence on the angels becomes two (*Your angels excel in
      strength…* / *May they strike down…*). Light grammar: commas after a form of address, *gave his life*, *be in
      vain* for *turn to vain*, *Begone from*. No *amen* is added.
    - **Polish written from the English, the verses too** — a plain modern rendering, so the spoken Polish reads like the
      rest of the prayer (the Gdańsk Bible is quoted in notes, not spoken here). *Father God* is *Boże Ojcze*, *through
      the name of* is *w imię* (#137), *strongholds* are *warownie* and *heavenly places* *okręgi niebieskie*, as in the
      library. No sentence shows the speaker's gender, so no m/f/n forms (#26). `SEED_VERSION` 14.

## A prayer for freedom in Christ (owner request, 2026-12-03)

142. **The owner's own Polish prayer *Wolność w Chrystusie* joins the library with an English translation** (*Freedom in
    Christ*, `*.freedom-in-christ`, 61 sentences each). Like #141 it belongs to no series: no prefix, no tag. Needs
    *Witchcraft & evil altars* (it renounces magic, divination, pacts and breaks spells and curses), *Generational
    curses* (the part on the family line), *Strongholds & bad patterns* (the strongholds of lies in the mind).
    - **The Polish is the owner's wording.** The section headings (*Skrucha*, *Przebaczenie* …) are not spoken: the
      note lists the steps. The 25 references in parentheses leave the sentences for the note, in order (#132). Two
      sentences over 28 words and the armor of God are split at a colon or comma (#138); *Ufam Tobie* (two words) joins
      the sentence before it. The opening *In the name of the Father …* joins the next sentence in both languages, since
      the Orthodox prayer book has it as a text of its own (#130).
    - **The Catholic addition** (*Maryjo, Matko Jezusa …*, *Święty Michale Archaniele …*), marked optional in the
      original, goes to the note with the hint to add it to a copy: a builtin sentence is always checked, so it cannot
      be optional in the spoken text.
    - **m/f/n forms in seven sentences** (*taki, jaki jestem*, *otrzymałem*, *będę wolny*, *szukałem*, *dałem*, *sam
      sobie*, *jestem wolny*); the neutral forms rephrase (*z tym, kim jestem*, *mam wolność*) as in #26.
    - **The English is translated from the Polish**, sentence for sentence, with familiar KJV phrasing for the verses
      it echoes (*free indeed*, *no weapon formed against … shall prosper*, *it is finished*) and US spelling as in the
      rest of the library. `SEED_VERSION` 15.

## Prayer points against the powers of darkness (owner request, 2026-12-04)

143. **The prayer points of a deliverance-prayer website join the library in both languages** (`*.points-*`, tagged
    *Prayer points* / *Punkty modlitewne*). The owner chose every prayer listed on the site, saved the pages in their own
    browser and supplies them, taking the source on as in #126 (the site states its copyright and grants no licence).
    All 50 distinct prayer sets (pages that repeat another's text are folded into it): 161 texts, 3,706 sentences per
    language, after a pilot the owner approved (the fifteen sessions against witchcraft, *Breaking Stubborn Curses*,
    *Confessions That Bring Prosperity*). The library now holds ~17,300 sentences.
    - **The owner overrides the content rules for this series.** The prayers are strong and aimed at the powers of
      darkness, at spirits and at evil people; that is accepted, nothing is aimed at good people. Every fragment that
      was flagged when the site was mapped (harm wished on enemies, in-laws and rivals in a marriage, the womb and
      pregnancy, physical acts such as vomiting evil food, sexuality, a slur) stays as written, by the owner's decision.
    - **Only what is prayed aloud.** Teaching, testimonies, adverts, verse lists and the lists of named cults and
      spirits stay out. Every prayer point stays, in order and in its words, with only the edits speech checking needs:
      typos and scanning errors, US spelling, words a recognizer cannot write (*shew* → *show*), slashes and *etc.*,
      numbers spelled out, points over 40 words split. KJV forms (*giveth*, *runneth over*) stay.
    - **No modern names** (#134): the author, the ministry and countries go (*Nigeria* → *my nation*); God's name,
      angels and every biblical name and place stay. Fill-ins become general words and the note says to name them or
      write them into a copy (#132); rubrics (*lay your right hand on your head*) move to the note.
    - **One text per session** where a page has sessions, titled by the session's topic (*Against Witchcraft: Destroying
      the Cauldron*), never by its number, since the library sorts titles alphabetically; the note opens with *Session 3
      of 15*. A text has at most 60 sentences: longer runs without headings are split into parts at a change of theme.
    - **Notes** say where a text stands in its set, which verses to read first, where spoken verses come from, how to
      pray it, and on every text touching illness or the body: *Pray this alongside medical help, never instead of it*
      (owner's choice).
    - **The Polish is translated sentence for sentence** with the library's glossary (*w imię Jezusa*, #137; *czary*,
      *sabat*, *zły ołtarz*, *duch wieszczy*, *mocarz*, *warownia*, *niemoc*, *odsyłam do nadawcy*); commands to a power
      read *Niech każdy …*. Gender-neutral wording where it reads naturally, m/f/n forms otherwise (#26).
    - **A block a page reprints from another page stays with the page that owns it** (#130): the session *My Destiny
      Shall Not Die* of the foundation set, the marine session of the witchcraft set and the second half of *Power
      Against Evil Patterns* (the points of *War at the Edge of Breakthrough*) are left out, and the note of the
      neighbouring text points to the other one; likewise where a page repeats confessions or points of another set.
    - **Where the page is garbled, the reading is a guess** made from the context and listed for the owner's review
      (a word lost in scanning, a cut-off point, a misprinted verse reference); a point given only as a reference is
      written out in the KJV when the page says to confess it.
    - The drafts (English and Polish side by side) and the script that checks and writes them stay outside the
      repository, like the trace of #126. `SEED_VERSION` 16.
    - **A re-seed reads only the segments of the texts it writes.** Each chunk of #126 read the whole segments table,
      so an upgrade grew with the square of the library; with the library almost doubled, a chunk now queries its own
      twenty texts, one indexed query each (`anyOf` over the twenty walks a cursor and was slower). Writing the library after the first start now takes at least ~9 s
      (the 2 s wait, then 47 chunks with the 150 ms pauses that keep the screens responsive, unchanged), longer in
      Firefox; e2e tests allow 60 s each and 45 s for the library.

## Prayer sets, search, gentle checking and the prayer review (owner request, 2026-12-05)

Design: [superpowers/specs/2026-12-05-sets-search-gentle-review-design.md](superpowers/specs/2026-12-05-sets-search-gentle-review-design.md).

144. **A prayer split into parts for its size is a set, and its parts lead from one to the next.** Each part of the
    prayer points (#143) carries `set: { key, title, part, parts }` — written by the build script from the title prefix
    all the parts share in both languages (*Against Witchcraft* / *Przeciw czarom*), 23 sets of 2–21 parts per language
    — copied onto the text row by the seed (`SEED_VERSION` 17), optional in backups, never copied into an own copy (a
    copy is the owner's own prayer). Other series (strongholds, the Orthodox book) are not sets: their texts stand alone.
    - **Library:** the parts of a set are one card where the first of them would appear (stack icon, *21 parts*, how
      many said, *Next: part 8 · Power over Inherited Poverty*), its parts listed in order inside; while searching or
      filtering it lists the parts that answer, open when they are not all. A chip **In parts** (`?sets=1`) next to
      *Filters* lists the sets only. The status line still counts texts.
    - **The part to say next** follows the one said last; after the last part (or before any) it is the first part
      not said yet, else the first — a set is prayed in order, and coming back to it should not need remembering where.
    - **Text page:** a strip *Part 8 of 21 · Against Poverty* with *Previous part* / *Next part* (replacing the history
      entry, so the back arrow still returns to the library) and every part listed, said ones ticked.
    - **Summary:** after a session of one part, the main action is **Next part** — it starts that part at once.
    - *More for this need* skips the text's own set (the strip lists it) and takes one part per other set, so four
      suggestions are four prayers, not four parts of one.
    - The session builder's picker keeps a set's parts together in part order, each marked *Part 3/14*.

145. **The search waits for the typing, and forgives a typo.** The box keeps what is typed and writes the URL 250 ms
    after the last key (at once on Enter or when cleared); ranking reads a deferred value, so typing never waits for
    ~470 texts to be ranked. The session builder's picker waits 200 ms the same way.
    - The **note** (#132) is searched too, at half the weight of the words, and **digits** count as words (*Psalm 91*).
    - **One typo forgiven** in a title, need label or tag: a query word of five letters or more that matches nothing
      exactly may match a word one edit away (two from nine letters; a swap of two letters is one edit), at a third of
      the weight, so an exact match always ranks first. Not in the words of the prayers: across ~17,000 sentences
      a typo finds too much.

146. **Gentle checking forgives words of one's own** (refines #133). The owner prays with words of their own between
    the words of a prayer, and a recogniser often hears one word as two; any added word failed the try, so gentle was
    gentle only on words left out. Gentle checking — the default — now asks whether the words of the sentence were said,
    in their order: 60 % of them, as before.
    - **Added words do not fail a try**, before, between or after the words, up to as many as the sentence has and at
      least six (`extraAllowance`): unlimited additions would let any long talk pass a short sentence. Beyond that the
      try fails as before (*extra*). They do not stand in for words left out; the words said backwards do not pass.
    - **Polish: another form of the same word counts as said** (*Jezusie* for *Jezusa*, *duchowym* for *duchowego*): both
      words of five letters or more, lengths at most three apart, sharing their first letters — at least four, and 70 %
      of the shorter word (`isInflection`), so *zbawienie*/*zbawiciela* stay apart. A near match, never an exact one; English
      keeps its rule (an ending there changes the word, and a recogniser rarely confuses it).
    - **Live mode** reads the same rule: a prefix may hold the added words, but never more than three in a row — a
      longer run is more likely the next sentence, reached for a word left out at the end of this one, and the pause
      settles such a try with the whole rule, as does the overflow — it waits for the allowance, and a try that passes
      the whole rule when it comes is accepted, not rejected. A pause in the middle of
      the sentence holds however many words of one's own came before it; **a fresh start after a slip is not a try**
      (the slip is dropped, where strict rejects it).
    - The player says nothing about an accepted sentence; the review at the end shows what was said (#148). Strict keeps
      every rule of #133. XP follows coverage, so added words neither earn nor cost points.

147. **The recogniser hears more, and is told what comes.** Web Speech now returns five hypotheses instead of three; the
    matcher scores each and keeps the best (#146 absorbs what a hypothesis adds or inflects differently).
    - **Contextual biasing** (`SpeechRecognition.phrases`, Chrome; on-device recognition only): the player hands the
      engine the sentence to say and the next two, and their words of five letters or more (`biasPhrases`, at most 40
      phrases, the sentence to say first), read at every start and every live restart. Moderate boosts (3 for the
      sentence, 2 for its words, 1.5 and 1 for the next ones, on a 0–10 scale): enough to tip a close call, not to make
      the recogniser hear words that were not said.
    - Feature-detected (`SpeechRecognitionPhrase` and `phrases` on the recogniser); cloud recognition and other browsers
      listen as before. A recogniser that answers `phrases-not-supported` is started again without phrases, and the
      engine stops offering them for the rest of the page.

148. **The prayer review: what was said, with the slips marked, at the end — and the last five times of each text.**
    While praying the player stays quiet about an accepted sentence (perfectionism hurts there); the review comes when
    the prayer is done.
    - **A recitation** is kept when a whole text has been gone through in a session — every sentence of its block said or
      skipped (`isBlockSettled`), written in the transaction that settled the last one (`recordAttempt`, `skipEntry`):
      each sentence as written, what was heard on its last try (the accepted one, or the last before a skip), its
      coverage and tries, the way of checking it was said under, the title then. Attempts now store their place in the
      plan (`entryIndex`), so a sentence said twice in one session is told apart; older attempts are found by their
      sentence.
    - **Only with *Save transcripts* on** (it is what was said) and **never for a Bible reading** (read once, not
      repeated). **Five per text**: writing a sixth drops the oldest. New table `recitations` (Dexie v8), in backups
      (optional for older files), restore points and the e2e round trip; rows of retired texts are dropped on restore.
    - **Shown** on the session summary (*How it went*, one card per text said in full, the first open) and on the text
      page (*Your last five times*, newest first). Each sentence is drawn from what was heard (`reviewSentence`): words
      said, said differently (dotted), left out (struck through, in their place), misheard (→ what was heard), and words
      of one's own in grey — not mistakes under gentle checking, slips under strict. A line counts the sentences, the
      slips and the words of one's own; *Only the slips* narrows the card to the sentences with one; a sentence with a
      slip sits on a tinted ground; a skipped one says so, and how many tries it took.
    - With *Save transcripts* off, both places say that the review needs it, with a link to the setting.
    - The player's verdict on a failed try draws words of one's own in grey too under gentle checking — unless the try
      failed for them (more than the allowance): then they are drawn as the mistakes they were, there and in the review.
    - What is kept is what was said for the sentence: in live mode the previous sentence's tail, heard again at the start
      and skipped by the matcher (#41), is left out of the transcript (`AlignmentTable.skipped`).

149. **Every prayer can be passed on: a link that opens it in anyone's Teleo.** No server, so the prayer itself is the
    link (in the `#…` part, never sent to a server).
    - **A library prayer** travels by its key, `#/p?k=<builtinKey>` (old keys mapped by `renamed.ts`): short, and the
      recipient's own copy opens, in their grammatical form. **An own prayer** travels whole, `#/p?t=<code>`: JSON
      `{ v, title, lang, type, split, sentences, needs?, note? }` → UTF-8 → `deflate-raw` (CompressionStream) →
      base64url, `z` in front; plain base64url JSON (`j`) where the browser cannot compress. Decoded strictly
      (`decodeOwnPrayer`: exactly those keys, the editor's limits — a 120-character title, 150 sentences of at most 80
      words, at most six needs, a 4,000-character note — and at most 256 KB unpacked); anything else is "damaged".
      Past 12,000 characters no link is offered: the words, picture and film are. **A Bible reading is not shared**
      (a hidden text made when the reading starts).
    - **Screen `/p`** (`src/screens/SharedPrayer`, open before onboarding like `/friend`): a library prayer this device
      has opens its page at once; otherwise the prayer is shown whole (title, note, sentences) with *Add to my prayers*
      (an own prayer — `addSharedPrayer`; the same title, language and words already among one's own open that one
      instead of a copy) or, on a first visit, *Start with Teleo*: onboarding, then back to the prayer
      (`src/lib/returnTo.ts`, session storage, only `/p?…` and `/friend?…` paths).
    - **Where**: *Share* in the text page's action row and an icon in its sticky bar once the row has scrolled away
      (`PageHeader barAction`); *Share this prayer* on the summary of a session of one prayer. The sheet
      (`PrayerShareDialog`): *Send the link* (the system share sheet: title, a one-line invitation, the address; copied
      where there is none), *Send the words* (the whole prayer as text, the address at the end), *Or send through* —
      copy the link, WhatsApp, Telegram, Facebook, X, e-mail — then the pictures and films (#150).

150. **Pictures and films for the networks, made on the device.** Drawn on a canvas in the "gilded icon" (fixed
    pigments: a shared picture has no theme), in four formats named by what they suit: **story** 1080 × 1920
    (Stories, Reels, TikTok, Shorts, WhatsApp Status), **post** 1080 × 1350 (Instagram and Facebook feed), **square**
    1080 × 1080 (any feed, messengers), **wide** 1600 × 900 (X, YouTube, LinkedIn, links).
    - **Safe areas**: on 9:16 nothing that matters lies in the top 160 or bottom 240 units, where the networks put
      their bars, name, caption and buttons (`safeArea`).
    - **A prayer's picture**: rubric, title, the sentences that fit (the type shrinks to a floor, then "…" and *the
      whole prayer in Teleo*), the foot (mark, invitation, address). **A prayer's film** (story, post): the title, then
      each sentence lit word by word at a speaking pace — what Teleo does while one prays — under a running title and a
      progress rule, then the closing. A sentence lasts 1.4 s + 0.38 s a word (3–8 s), at most 60 s in all; silent
      (the networks add their own sound).
    - **Encoding**: MP4/H.264 through WebCodecs and Mediabunny (MPL-2.0, a lazy chunk loaded on *Make the film*),
      30 fps, 3 Mbit/s, a key frame every 2 s; WebM (VP9, VP8) where H.264 cannot be encoded (Firefox), with a note that
      some networks want MP4; no films where there is no `VideoEncoder`. A film is made on request and then shared:
      iOS lets a share sheet open only right after a tap.
    - **Sharing a file**: `navigator.share({ files })` where the browser can, else a download. Layout and timing are
      pure (`src/domain/share/media.ts`, text measured through an injected function) and unit-tested; the painters
      live in `src/components/share/media/`.

151. **Send Teleo to friends: a banner under the support window, with ready materials.** As the cause apps do ("send
    it to friends; the film and the description are ready"): the simplest help is passing the app on.
    - **The banner** (`ShareAppBanner`) sits under the support window on the five main screens (#128): *Send Teleo to
      your friends*, one line, **Recommend Teleo** (the system share sheet: an invitation and the address) and **Ready
      materials** — a sheet with the post's description and hashtags to copy, the app's pictures in all four formats and
      its film (story, post): the Guardian, *Pray aloud*, a sentence of the Lord's Prayer lit word by word over a
      listening microphone, three points (free, no ads, no account; private; hundreds of prayers in two languages),
      the address. All in the interface language.
    - **Link previews**: Open Graph and X card tags in `index.html` with `public/og.jpg` (1200 × 630; a JPEG of about
      100 KB, as WhatsApp drops previews of more than about 600 KB), drawn by the same code: `npm run og` (Vite +
      headless Chromium on `scripts/social/render.html`, `src/dev/socialRender.tsx`); the picture is committed and kept
      out of the precache. `npm run og -- --preview <folder>` draws every picture and a few frames of every film, in
      both languages, to look at.

152. **The supporters' Discord: the invite comes with the coffee's thank-you, never in the app.** Owner request
    2026-12-07: whoever pays should be able to join the Teleo Discord (the server *Teleo - prayers and affirmations!*).
    - **The payment is the gate.** The invite (never expires, no use limit) sits in the thank-you that buycoffee.to and
      Buy Me a Coffee show after a payment and send by e-mail: two buycoffee.to templates (one-time ranges, subscription
      tiers) and Buy Me a Coffee's *Thank you message*. No account, no OAuth, no list of payers, no server.
    - **The app only says so**: one line under the coffee in the support window (`support.discord`), with no link, so
      the invite stays out of the published code. A leaked link is replaced in the thank-yous; the app does not change.
    - **The jars are shared** with Emmanuel, GYM TRACKER and the author's other apps (#80, #119), so the thank-you names
      no app and carries Emmanuel's invite beside Teleo's. Emmanuel works the same way (its DESIGN §21).

152. **The library tells the said from the not yet said.** Owner's request (2026-12-07).
    - **Said** means gone through in full at least once (`isSaid`: `repetitions > 0`) — the number on a text's card, the
      check on a part of a set. A text begun and left halfway is not yet said.
    - Two chips beside *Filters* (in the library's sticky bar, #153): **Said** and **Not said yet**, each with how many texts it would show
      (every other filter applied, the need too); a second tap on the pressed one lets go. In the URL as `said=yes` /
      `said=no`, so it survives opening a text and coming back, like every library filter (#125). The need chips count
      within it.
    - Offered once anything has been said: on a fresh library everything is "not yet said" and the row would only take
      room. A pressed chip stays while its filter is in the URL.
    - A set's card shows the parts that match (#144): *Not said yet* on a half-said set lists the parts still to say.

153. **Sharing in sight on every screen, and the library's search and filters in sight while its list scrolls.** Owner's
    request (2026-12-07): a sticky banner under the support banner that makes sharing more visible; sticky filters
    while searching for prayers.
    - **The share ribbon** (`ShareStrip`): a second band under the gold support ribbon, sticky with it, on every screen
      of the tab layout but a form being filled in (route handle `form`) — and, like the support ribbon, never in a
      session. Vellum, lapis words, 2.75 rem: the band itself (*Recommend Teleo to friends*) opens the phone's share
      sheet with the invitation and the address (copied, with a toast, where there is none); a *Materials* pill opens
      the ready description, pictures and films (#151). Nothing to dismiss, like the support ribbon (#128). The card
      under the support window stays: it says why.
    - The chrome grows only where the ribbon is: `--share-h` is 0 and becomes 2.75 rem by `:root:has(.share-strip)`
      (unlayered, next to `:root`: in a cascade layer the unlayered `:root` would win); `--chrome-top` adds it, so the
      app bars and the scroll padding follow.
    - **The library's sticky bar**: the search box and one row of chips — *Filters*, *Said*, *Not said yet* (#152),
      *In parts* — stick at `--chrome-top`, over the app bar: on this top-level screen it only repeats the title, which
      the tab bar shows too, and the phone keeps 48 px more of the list. What it adds beyond the app bar joins the
      page's scroll padding (`--sticky-extra`, measured), so focus and jumps land below it. *What do you pray for?*
      (areas and needs) stays in the page, with *The Bible* beside its heading. A filter changed while the list was
      scrolled under the bar starts the list again at its top, right under the bar.
    - Both bars are opaque: dark words scrolling under a 98 % vellum still showed as ghosts.

154. **Favourite prayers, favourite sentences, and an own prayer put together from them.** Owner's request
    (2026-12-08): star favourite prayers and have a list of them; star favourite sentences in any prayer and have a
    list of those; then compose own prayers from those sentences.
    - **Own tables, not fields on a text** (Dexie v9): `favorites` (`textId`, `createdAt`) and `savedSentences`. A
      re-seed of the library rewrites the builtin text rows and may give their sentences new rows; a star must survive
      both. In the backup (optional for older files), dropped with a retired builtin (`retired.ts`) like every row of
      a text. Deleting an own text takes its star away; its saved sentences stay, with the title kept beside them.
    - **A saved sentence keeps its words** (`SavedSentence`: text, sentence row, place, words, language, type, title).
      A text's page finds it by the sentence row, or — once that row was replaced — by the same words
      (`savedFor`). Listed in the interface language only (one language at a time).
    - **Where the stars are:** on a text's page beside the large title (and in the compact bar once it scrolled away),
      and one per sentence (44 px, `aria-pressed`, a gold-tinted row when kept). A star given says so in a toast with
      the way to the list (one favourites toast at a time); a star taken away says nothing — the star itself shows it.
      Library cards of favourite texts carry a small gold star.
    - **The favourite prayers are a library filter**, not a screen: the chip *Favourites N* in the sticky bar (#153),
      `fav=1` in the URL, shown once anything is starred. Favourites also lead *Start here* in the unfiltered library.
      With the filter on, a card above the list leads to the favourite sentences.
    - **Favourite sentences** (`/library/sentences`, library tab): grouped by text (latest saved first, each text's
      sentences in its order), the text's title a link back to it (its back arrow returns here). A star there takes a
      sentence off the list, with *Undo*.
    - **Composing is choosing, not a new editor:** tap sentences in the order they are to be prayed (numbered as
      tapped; *Choose all* per text), then *Make a prayer* opens a sheet to set the order (up/down, take out) and *Open
      in the editor* hands the sentences to the usual new-text editor in the router state (`ComposedDraft`, checked on
      arrival): split by line so no sentence is split at its commas or joined to the next, a prayer unless every
      sentence is from an affirmation. The person only gives it a title and can still change everything; it is then an
      own text like any other (sharing, tasks, sessions, review).

## A prayer of thanks for fulfilled dreams (owner request, 2026-12-10)

155. **The owner's own Polish prayer of thanks joins the library with an English translation** (*Dziękczynienie za
    spełnione marzenia* / *Thanksgiving for Fulfilled Dreams*, `*.dreams-fulfilled`, 34 sentences each). Like #141–#142
    it belongs to no series: no prefix, no tag. Needs *Thanksgiving & joy* (first) and *Breakthrough*.
    - **The repetition is the prayer**: one opening in the name of Jesus Christ, then the same thanks eleven times to God
      the Father, eleven to Jesus Christ and eleven to the Holy Spirit — kept as 33 sentences, not folded into a count,
      so a full pass is one text repetition (#22) and the player shows where one is. The note says so, so the repeats
      do not read as a mistake. The tracker never swallows a genuine repetition (#41).
    - **The Polish is the owner's wording**, punctuated: a comma after each address (*Boże Ojcze, dziękuję Ci …*) and
      before *co jest*; the owner's dash after *W imię Jezusa Chrystusa* becomes the library's em dash. *Spełniłeś* is
      said to God, so no sentence shows the speaker's gender: no m/f/n forms (#26).
    - **The English** keeps the perfect tense of the thanks (*I thank you that you have fulfilled all my dreams*) and
      *Father God* for *Boże Ojcze* (#141).
    - **Known limit**: on recognisers that report cumulatively (Chrome-family on Android), #131 drops a result that
      repeats the one before within the same recognition run, so a second identical sentence may not be heard until the
      run restarts; iOS restarts per phrase, desktop keeps repeats, tap mode starts fresh each time. To be checked on an
      Android phone. `SEED_VERSION` 18. — Seen on the owner's phone the same day, fixed by #156.

## A sentence said again on a phone (owner report, 2026-12-10)

156. **A sentence the text repeats is heard again on recognisers that report cumulatively.** Owner report on
    *Thanksgiving for Fulfilled Dreams* (#155): the first of identical sentences in a row was taken, the next one
    started to show, vanished and was never heard; switching the microphone off and on helped. Cause: live mode keeps
    one recognition run (#39), and `collapseCumulative` (#131) dropped every result that repeats or shortens the last
    one it kept, as a late copy. Said again, a sentence arrives as reports of its growth (*Boże*, *Boże Ojcze*, …) — each
    of them a prefix of the sentence before, so all were dropped; a misheard first word (*Może*) showed until the
    recogniser corrected it into a prefix. A new recognition run starts from an empty list, hence the workaround.
    - **The same words said again grow anew from their first words.** Dropped reports in a row, each growing the one
      before and opening with at most half of the last kept words, are a new utterance once there are three of them
      (`SAID_AGAIN_REPORTS`, as `showsGrowth` asks three reports for cumulative reporting). A late copy comes once and
      holds most of the words, so it is still dropped; a revision that grows again from most of the words too.
    - **The same rule keeps the sentence before** when the next one opens with its words (*Ojcze, dziękuję Ci za
      wszystko* → *Ojcze, dziękuję Ci za zdrowie*): its growth reports used to be dropped until one counted as a revision
      of the sentence before and replaced it.
    - **Trade-off**: the first two reports of a sentence said again (a word or two) show a moment later. A recogniser
      that sends the repeated sentence whole in one or two reports is still taken for a late copy — only a new
      recognition run helps there. Desktop Chrome, Edge and Opera keep their results as they come, unchanged.

## The power of the Spirit in me (owner request, 2026-12-10)

157. **A declaration of the Holy Spirit's power, with thanks, joins the library in Polish and English** (*Moc Ducha we
    mnie — wyznanie i dziękczynienie* / *The Power of the Spirit in Me — Declaration and Thanksgiving*,
    `*.spirit-power`, 59 sentences each). Asked for "like *Dziękczynienie za spełnione marzenia* (#155)": first the
    strongest biblical affirmations of the Spirit whom Jesus gave and of God's power, then thanks for power, victory,
    the desires of the heart and fulfilled dreams. Like #141–#142 and #155 it belongs to no series: no prefix, no tag.
    Needs *Faith & identity* (first), *Thanksgiving & joy*, *Scripture*.
    - **Wording chosen with the owner**: 45 verses (Rom 8, 1 Cor, 2 Cor, Eph 1–3, John 7/14/16, 1 John, Isaiah …)
      gathered, phrased in modern Polish, then turned into the first person; the owner dropped one (2 Cor 4:7, the
      treasure in jars of clay). Paraphrases are our own — no modern copyrighted translation is quoted. Verse
      references go to the note (no digits in sentences, #132), in prayer order.
    - **The opening and the thanks follow #155**: *W imię Jezusa Chrystusa — Boże Ojcze, Stwórco wszystkiego, co jest …*;
      the thanks go to the Father, to Jesus Christ (who gave the Spirit, John 16:7) and to the Holy Spirit, four each,
      plus one thanks for *far more than I ask* (Eph 3:20) and a doxology. Each is said once, not eleven times.
    - **Few gendered forms**: sentences were phrased so that the speaker's gender rarely shows (*Duch Święty zstąpił na
      mnie i dał mi swoją moc* instead of *Otrzymałem moc*); two keep m/f/n variants (*Jestem pełen / pełna mocy …*,
      *Narodziłem / Narodziłam się z Boga …*), the neutral one says it without a participle (#26).
    - **English thanks for dreams say *made all my dreams come true***, not #155's *fulfilled all my dreams*: three
      identical sentences would make the duplicate check (#130) take the new prayer for a copy of the four distinct
      sentences of #155. The Polish already differs (#155 says *dziękuję Ci za to, że …*). `SEED_VERSION` 19.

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
      the 1916 record (high-pass, low-pass, FFT denoise), fades, normalises (targets −16 LUFS music, −20 LUFS harp,
      −1.5 dBTP) and writes six MP3s (~470 KB) to `public/sounds/`, committed and precached for offline use. The
      shipped harp files measure about −17 to −19 LUFS; the owner approved them as they are.
    - **Without sound** (setting off, audio unavailable — a suspended AudioContext that does not resume within 300 ms
      counts — or clip not loaded) the overlay shows for five seconds, with the old goal chime when sounds are on;
      under `prefers-reduced-motion` the rays stand still.

## Fifteen prayers from the owner (owner request, 2026-12-11)

160. **Fifteen prayers the owner sent join the library in English and Polish** (`*.joy-peace`, `*.gods-power`,
    `*.morning-offering`, `*.pleasing-to-god`, `*.good-humour`, `*.benedictus`, `*.healing-in-illness`,
    `*.sick-loved-one`, `*.st-francis`, `*.st-chrysostom`, `*.serenity`, `*.genuine-friends`, `*.real-love`,
    `*.true-friendships`, `*.soulmate`; 108 sentences in each language). Traditional prayers (Saint Francis, Saint John
    Chrysostom, the Benedictus, the Serenity Prayer, for a life pleasing to God, for good humour) sit beside
    contemporary ones for joy, power, healing, friends and love. Like #141, #155 and #157, each stands alone: no series
    prefix, no tag, one to three needs. Friendship prayers go to *Grief & loneliness*; love prayers go to *Finding a
    spouse*. Contemporary texts come from the owner, as in #126; no author is named (#134). The draft the owner approved
    is `docs/superpowers/specs/2026-12-11-library-fifteen-prayers-design.md`.
    - **Edited only for speaking and checking.** Verse references go to the note (#132). Long runs are split at their
      semicolons (3–40 words). A lone *Amen* joins the sentence before it. Quotation marks inside sentences are
      dropped. Each prayer keeps the source's capitalisation of *you* for God. Titles follow the library's style:
      *A Morning Prayer* already exists, so the morning self-offering is *A Morning Offering* / *Poranne oddanie się
      Bogu*.
    - **The healing prayer is said for oneself** (owner's choice). The source prayed for "your servant … his body", and
      Teleo has no gender for a third person. The prayer for a sick friend stays an intercession, phrased neutrally:
      *my loved one … they* / *ta bliska mi osoba … jej*. Its note asks the reader to say the name in their heart. Both
      notes say to pray alongside medical help.
    - **The prayer of Saint John Chrysostom is modernised** (*hast*, *dost*, *thee* → *have*, *do*, *you*; owner's
      choice). The archaic forms are harder to say and to recognise.
    - **The Benedictus says its Glory Be as one sentence.** Said as two, its sentences would match the core *Glory Be*
      and fail the duplicate check (#130).
    - **Polish is our own plain modern rendering**, including the Benedictus and the Serenity Prayer. No copyrighted
      modern translation is quoted (#157). Sentences avoid showing the speaker's gender, using infinitives, *kimś, kto*
      and *bliska mi osoba*. The one exception is the end of the Serenity Prayer, which has m/f/n forms (#26).
      `SEED_VERSION` 20.

## UX laws pass (owner request, 2026-12-12)

161. **The app walked against a list of UX laws** (proximity, similarity, Von Restorff, cognitive load, Hick, Miller,
    recognition over recall, Jakob, Fitts, serial position, Zeigarnik and peak-end, social proof), at 390 px on a fresh
    install and after a first session, "free hand, keep every feature". The draft is
    `docs/superpowers/specs/2026-12-12-ux-laws-design.md`. What changed:
    - **One lit button per screen.** Lapis-filled buttons mark the one next step: Sessions lights the *Resume* card or
      else the first card's *Start* (the others are secondary); Tasks lights the first task still due; on Today the
      tasks' *Say* is secondary under the hero *Start*; *New text / New session / New task* in the headers are
      secondary; a text page's *Next part* is secondary under *Say it now*.
    - **Text page.** *Say it now* spans the width (Fitts); *From memory*, *Daily task* (shorter tile label:
      *Codzienne zadanie*), *Share* and *More* are equal tiles in one row (`ActionTile`, icon over label) instead of
      five buttons of three styles over three ragged rows. Order: the text, its review, *your progress* and *history*,
      then needs, tags and the built-in note, and *More for this need* last (the way on comes at the end).
    - **Summary (peak-end).** New achievements come right after the numbers (and the tasks advanced), before the
      review and the share card. Under the goal ring: *N more sentences to today's goal* / *Today's goal reached*.
    - **Today (Hick, Zeigarnik, social proof).** *Pinned sessions* leaves out the session *Start* already starts (on a
      fresh install the heading goes). *Pick up where you left off*: the prayer in parts said most recently (within 30
      days) whose next part is still ahead (`setToContinue` in `src/domain/text/sets.ts`). *With friends this week*: the
      week's top three of the friends' board, you always among them (`boardTop`), only when a friend's card came
      through a link — the only real usage signal Teleo has (no server, no invented numbers); it opens the board
      (`/progress?section=leaderboard`).
    - **Progress (goal gradient, Miller).** *Almost there*: the three locked achievements with the largest share done
      (`closestAchievements`); every category starts folded.
    - **Settings (Miller, recognition, progressive disclosure).** A chip map of the sections under the title. In
      *Speech* the everyday choices come first; the engine and offline Whisper fold into *Recognition engine* (its
      summary names the engine), open when Whisper is chosen or for `?section=engine` — the "no speech engine" help
      link goes there now.
    - **Library (recognition over recall).** Focusing an empty search box offers up to five recent searches per
      language as chips, with *Clear*. Remembered on Enter or when a result is opened (`src/domain/text/recentSearches.ts`
      rules, `src/lib/recentSearches.ts` store). Kept in `localStorage` on this device only — never in a backup, as a
      search can say what someone prays about — and removed by *Delete all data*. The row hides 250 ms after the box is
      left: hidden at once, the filter chips under it jumped up between the press and the release of a tap and the tap
      missed. Equal points share a place on the leaderboard too, as on Today's friends card.
    - Not changed on purpose: the support and share ribbons, the support window and the share banner (#128, #151,
      #153), the session player (already one 80 px microphone and nothing else loud), onboarding, the tab order.

## The sinner's prayer and a communion for home and land (owner request, 2026-12-12)

162. **Two prayers the owner asked for join the library in English and Polish**, written by us from Scripture:
    *The Sinner's Prayer* / *Modlitwa grzesznika* (`*.sinners-prayer`, 18 sentences) and *Communion to Cleanse My
    Home and Land* / *Komunia na oczyszczenie domu i ziemi* (`*.communion-home-land`, 33 sentences). Like #141, #155
    and #160, each stands alone: no series prefix, no tag.
    - **The sinner's prayer is for a first turning to Jesus**, short and plain: sin and sorrow, faith in his death and
      resurrection, forgiveness, opening the heart, the confession of Romans 10:9-10, the Spirit, thanks, a new
      creation, a first step in prayer and the Word. It is not *A Prayer of Salvation* (`*.life-salvation`, a longer
      recommitment from a teaching). Needs *Repentance & holiness* (first — *Nawrócenie* is its Polish label),
      *New beginnings*, *Faith & identity*. Its note says that faith saves, not the exact words, and what to do next
      (tell someone, read John, find a community).
    - **The communion is a remembrance at home for the cleansing of a household, a home and its land**: remembrance
      and self-examination (1 Corinthians 11), the bread, the cup, the household under the blood (Joshua 24:15,
      Exodus 12), then the home and the land (2 Chronicles 7:14), and thanks. It is not *When I Take Communion*
      (`*.life-spirit-communion`, for one's own body and life). Needs *Home & family*, *Protection*, *Closeness to God*.
      Its note says when to take the bread and the cup and that one can walk through the rooms from *I dedicate this
      home to you* on — never as sentences to say (#132).
    - **A Catholic reader is not left out**: the note adds that where the Eucharist is celebrated only at Mass, the
      prayer is said as a spiritual communion, without bread and cup, or after Communion in church. The owner can drop
      this line.
    - **Polish shows the speaker's gender only twice** (*grzesznikiem/grzesznicą*, *zgrzeszyłem/zgrzeszyłam*, with
      neutral *n* forms, #26); the communion has none. Verses go to the notes, Polish psalm numbering in Polish
      (Ps 34,8 for Psalm 34:7). `SEED_VERSION` 21.

## The course *Biblical Truths of God* (owner request, 2026-12-13)

163. **A course of 85 lessons, drawn from the owner's guide *Biblijne Prawdy Boże*, each a short reading and then a
    prayer said aloud in Teleo.** The owner asked for micro-readings in order, each followed by a prayer task, starting
    with the sinner's prayer and then building the habit and the skill of praying, at 2–3 minutes of reading and 2–3
    minutes of prayer.
    - **Nine parts.** *Start* (the new birth with the sinner's prayer, then the way ahead), *School of prayer* (ten
      lessons of our own: the Father, praying always, kinds of prayer, a five-step rhythm, praise, requests,
      intercession, listening, praying the Word, a habit), then the guide in its order: *A prepared heart*,
      *The exchange at the cross*, *Foundations*, *Prayer, deeper*, *The many colours of love*, *True identity*,
      *Grace*, which ends with *What next*. The prayer school comes second because the owner wanted the competence of
      prayer built early: every later prayer uses its rhythm.
    - **Every prayer has the same five steps** — enter with thanks, the truth of the lesson, the heart's answer, others,
      a close — and ends *W imię Jezusa, amen.* / *In the name of Jesus, amen.* Lesson 1 says the library's sinner's
      prayer word for word (#162; a content test holds them equal).
    - **Readings are adapted, not copied**: shortened to 2–3 minutes with every caution kept (healing and medicine,
      curse and cost, the limits of authority); no chapter or part numbers of the guide; no authors or teachers
      named (#134); the reader addressed without a gender in Polish (no *-łeś/-łaś*), prayer sentences in `{m,f,n}`
      only where the speaker's gender shows (#26). Verses in Polish follow the Polish Bibles (Rz 8,1), English the
      World English Bible wording (with "the LORD" for the divine name). The exchanges at the cross get a *He took /
      You receive* box; "check it in Scripture" stays as a box. Lesson titles that would name the reader with a
      masculine noun are plural or verbal (*Święci w Chrystusie*, *Królewskie kapłaństwo*, *Służyć i królować*). The
      last lesson, *What next*, lists eight needs, each with links to the lessons to go back to (a `need` block).
    - **Content as lazy chunks** `src/content/course/{pl,en}.json` (`loadCourse`), the same lesson ids and order in both
      languages, never loaded at start-up. Types and pure rules in `src/domain/course/` (`progress.ts` — next lesson,
      summary, minutes; `markup.ts` — `**bold**`/`*italic*` only).
    - **A lesson's prayer is a hidden text** (`source: 'course'`, id `course:<lang>.<lessonId>`,
      `TextItem.course = { lesson, number, of }`), written on first start in the speaker's grammatical form and
      brought up to date later with `replaceSegments` — like the Bible readings (#99), so the player, the matcher,
      XP, streaks, the goal and the prayer review (#148) all apply unchanged, and the library, search and tasks never
      list it (`isListedText`). Per-text achievements are skipped for it, as for Bible readings.
    - **Progress in a new table `courseLessons`** (Dexie v10, `id = <lang>.<lessonId>`), written in `finishRun` once
      every sentence of the prayer is said or skipped and at least one was said — the first time only. In backups
      (optional for old files), cleared with the progress tables.
    - **Soft order.** Every lesson is open; the course suggests the next one — the first not done after the lesson
      finished last (like the parts of a set, #144). Screens: `/course` (progress ring, the next lesson as the one lit
      button, *how it works* until three lessons are done, the parts as folds) and `/course/:lessonId` (reading, then
      the prayer task with *Pray* as the lit button, the prayer's words folded, *For today*, previous/next).
      Reached from the library (beside the Bible) and from Today (a quiet card for those who pray or have begun,
      gone once the course is done); the summary of a lesson's prayer leads to the next lesson's reading, not
      straight into its prayer — reading first is the point. The history links a lesson prayer to its lesson.
    - **Five achievements**, category *Course*: 1, 7, 21 and 50 lessons and the whole course (lessons counted once
      across both languages; `COURSE_LESSONS` is held to the content by a test).

## Scripture in the course, checked word for word (owner request, 2026-12-14)

164. **Every Bible quotation and reference in the course is checked against one translation per language.**
    The owner asked for the verses to be verified ("very, very important"). The guide the course was drawn from
    quoted from several Polish translations without naming them, some from memory, and some English verses had been
    supplied from memory too; a check against full texts found 145 of 241 Polish and 30 of 241 English verse blocks
    not matching any one translation word for word, and a few references in Catholic Polish numbering.
    - **One translation per language.** Polish: *Uwspółcześniona Biblia Gdańska* (UBG, 2017, © Fundacja Wrota
      Nadziei, free for non-commercial use) — modern Polish, the Received Text the course's tradition reads, and a full
      text that can be checked. English: the *World English Bible* (2020 stable text, public domain, "the LORD"). Both
      number verses alike (KJV numbering), so a Polish and an English reference always mean the same verse (Dn 6,10,
      not 6,11; Ps 22,3, not 22,4). The overview names both translations.
    - **Quotations are verbatim.** A verse block may start or stop mid-verse and may leave words out only where it
      shows "…"; case, punctuation and quotation marks do not count. Where the translation does not carry the point a
      lesson made from another one, the lesson changed, not the verse: *and so we are* (1 J 3,1, not in the Received
      Text) became 1 J 3,1-2 (*teraz jesteśmy dziećmi Bożymi*); *todah* is shown in Ps 50,14, where UBG says
      *dziękczynienie*; "Love" is quoted from 1 Cor 13:4 rather than added to 13:5-6. Prayers stay paraphrase — they
      are the speaker's words, not quotations.
    - **Claims about Scripture were checked too**, lesson by lesson, against the same texts: who said or did what
      and in which order (Peter fled before denying, Acts 10:45 amazed the believers from the circumcision, Acts 12:15
      said "you are crazy" first), Greek words (*philos* in John 15:15, *bios*/*zoe*, *sōphronein* in Rom 12:3),
      absolute statements that Scripture contradicts ("every preaching in Acts was confirmed by signs", "not once is
      God's will about a city or a career", "no greater grace" beside Jas 4:6), and references that missed their
      verse (Luke 16:2, 2 Kings 5:10, Acts 2:14-40). Acts 8:37 is not in the WEB, so other verses carry that point.
      Two teachings stay as the author's interpretation and are left to the owner: spirit sanctified once and soul
      in a process (Heb 10:10; 1 Thess 5:23), and Rom 14:23 applied to acting from guilt.
    - **Held by tests.** `src/domain/course/scripture.ts` (import-free, tested) reads references in both styles
      ("Rz 8,35.38-39", "Romans 8:35, 38-39", continued after "; ") and compares a quotation with its source.
      `npm run course:scripture` (`scripts/build-course-scripture.mts`) writes `src/content/course/scripture.json`,
      the text of every verse the course quotes or cites (UBG from scrollmapper, WEB from eBible.org, cached in
      `node_modules/.cache/teleo-bible`); it fails on a verse that does not exist (or that the WEB leaves empty).
      The course test then holds: every verse block word for word, every quotation in the reading that is followed by
      its reference word for word, the same passages in the same order in both languages, and only verses that exist.
      The file is used by tests only, never bundled.

## More goals: streaks, sentence milestones, every book of the Bible, every part of the course (owner request, 2026-12-14)

165. **Achievements now reward every step of a habit: streak goals of 2, 3, 4, 5, 6, 7, 11, 14 and 21 days, then one,
    two and three months; a sentence milestone after about every session; each book of the Bible; each part of the
    course.** The owner asked for streak goals from two days to three months, for milestones of sentences said
    (10, 25, 50, then every 50 to 100 000, every 1 000 to 500 000, every 10 000 to a million) and for achievements
    for reading on through the Bible and working through the course. Rule ids never change (#158); only new ones.
    - **Streaks** gain 3, 4, 6, 11, 21, 90 and 180 days (2, 5, 7, 14, 30, 40, 60, 100, 365 and 1000 were there). Today
      shows the next one under the streak — *Next goal: 7 days in a row, 2 more days* — the smallest goal above the
      current streak, whether or not its achievement is already held: a goal in sight pulls (#161).
    - **Sentence milestones are generated, not written**: 2 452 rungs as the owner listed them, one rule each
      (`sentences.<n>`, family `milestone`), with the named `total.*` rules (100, 500, 1 000, 5 000, 10 000, 50 000)
      standing as their own rungs. Round numbers weigh more (every 500 silver, 1 000 gold, 10 000 platinum,
      100 000 diamond, else bronze — about 1¼ XP per sentence on top). Copy follows a pattern — *Milestone: 1 250*,
      *1 250 sentences in total* — and twenty quips take turns, so neighbouring rungs never repeat. Thousands of rows
      would bury the gallery, so the milestones are one card at its top (next rung, the step to it, the last reached,
      *Reached: 26 of 2 452*), are left out of *Almost there* (a rung is always almost there) and of the gallery's
      count, and the summary shows the next one after a session.
    - **A veteran's first sentence after the update unlocks every rung already passed** (with its XP: what they would
      have earned all along). The player names the highest only and counts the rest; the summary folds the run into
      its highest rung and a line *And 397 more milestones on the way* (`collapseMilestones`). Unlocks are written in
      bulk.
    - **Every book of the Bible is an achievement** (`bible.book.<CODE>`, family `bibleBook`, generated): read to the
      end in either translation, measured in percent (`bookPercent` of `bibleMetrics`), its tier by its size (up to
      5 chapters bronze, 20 silver, 50 gold, more platinum — Psalms, Isaiah, Jeremiah). Named by the book, its quips
      by its division of the canon. The gallery shows them as a bookshelf — every book a chip, filled as far as read,
      gilded once finished, grouped by division — instead of 66 rows. Each division of more than one book has its own
      achievement (`bible.group.*`: the Law, the history books, wisdom, the major and the minor prophets, the Gospels,
      Paul's letters, the general letters), and the readings gain 3, 14, 50, 200, 500 and 2 000.
    - **Every part of the course is an achievement** (`course.part.<part>`, nine), counted by lesson ids kept in
      `src/domain/course/parts.ts` (import-free, held equal to the content by `course.test.ts`, so the lazy chunk
      never loads for it); lessons gain 3, 14, 30 and 70.
    - **Metrics are keyed** (`bibleBook.<CODE>`, `bibleGroup.<group>`, `coursePart.<part>`), part of `GlobalMetric`;
      the progress screen now measures the Bible, the course and full repetitions too — before, their bars stood at 0
      in the gallery while the unlocks counted them. Chapters per book and the divisions live in
      `src/domain/bible/books.ts`, checked against both shipped translations.
166. **Share materials are ready the moment the sheet opens: nothing to press before sharing** (2026-12-14). Opening
    the share sheet (a prayer's, or the app's *Materials to share*) draws every picture at once and then makes both
    films by itself, story first — there is no *Make the film* button any more. Measured on a test phone profile with
    the Lord's Prayer: pictures in about 0.3 s, the 9:16 film ready in about 1.9 s, the 4:5 in about 2.8 s.
    - **A film is drawn only where it changes** (`filmFrames` in `src/domain/share/media.ts`): the painter gives a
      frame key (`prayerFrameKey`, `promoFrameKey`), a new frame is cut where the key changes, and a still is held at
      most half a second (Mediabunny `CanvasSource.add(time, duration)`, variable frame rate). Fades and the reading
      light still get every frame; the long still stretches between them are painted and encoded once per half
      second, so players see the same film made in a fraction of the time.
    - **What is made stays made**: a module-level cache (`src/components/share/media/cache.ts`) keeps the pictures and
      films of the last three kits for the open app (keyed by the prayer's art or the app post), so reopening the
      sheet shows them ready at once; object URLs are revoked when a kit falls out. The codec check is cached per
      size. Nothing is written to disk or the database.
    - **The sheet is one row of tiles per kind** (pictures, films), scrolled sideways, each tile a preview with
      *Share* and an icon-only *Download*; a film tile shows its poster dimmed with a progress bar while it is made,
      *Up next…* while waiting, *Try again* if it failed. Leaving the sheet stops the work in progress; WebM stays the
      fallback where MP4 encoding is missing.
167. **Every achievement pops up at the moment it is earned: a medal, confetti, bells, a buzz, the XP and the next goal**
    (2026-12-15). The player used to name unlocks in a quiet line (toasts would have covered the prayer); the owner asked
    for a pop-up for each achievement that people enjoy. Now:
    - **What it shows**: the medal springs in with a gleam and twinkling stars, confetti bursts in the medal's metal and
      the palette, rays turn behind it; a kicker that grows with the tier (*Yes! A new achievement* … *Diamond! A
      legendary achievement*), the name, the tier, what it took (the description), the quip, the XP counting up, and the
      **next goal of the same kind** with a bar (`nextOnTrack`: the same metric and scope, the next threshold, never a
      hidden one) — *Lazarus, Come Out! 3 of 4*. The value is the metric's real value at unlock (`value` on
      `UnlockedAchievement`), so a jump past a rung measures right. A new level has a pop-up of its own with the Guardian,
      unless a `level.*` achievement for that level is already in the batch.
    - **The bigger the medal, the bigger the moment** (`CELEBRATION_STYLE`): bronze 4.5 s and 20 pieces of confetti up to
      diamond 7 s and 60; a synthesized run of bells up the scale (three notes for bronze, nine for diamond, a sparkle
      from gold up, no audio files) and a vibration pattern by tier. Sounds follow the *Sounds* switch.
    - **Order**: the daily goal's fanfare first (#159), then the pop-ups — at most three, the biggest ones, shown from the
      smallest up so the last is the peak — then the level. A run of sentence milestones folds into its highest rung; what
      is left out is named on the last pop-up (*And 4 more – all waiting in the gallery*).
    - **It never fights the prayer**: in the player the microphone pauses for the pop-ups as it does for the fanfare and
      listen-first, and starts again by itself; each pop-up moves on by itself (a bar at the bottom shows when), on a tap
      anywhere or on its button; Escape skips the rest. Hands-free sessions go on without a touch.
    - **Everywhere, not only in the player**: what the end of a session unlocks (sessions, a Bible reading, a course
      lesson — the summary's own) pops up over the summary, and what a new own prayer unlocks (`create.*`) over the
      screen it was saved on — through `src/stores/celebrations.ts` and `CelebrationHost` in `Root`.
    - **Can be switched off**: Settings → *Achievement pop-ups* (`celebrations`, on by default, optional in backups); off,
      the quiet lines come back. `prefers-reduced-motion` stills the motion (global rule), the words stay.
    - e2e: `finishOnboarding` switches the pop-ups off through Settings (tests about something else should not wait them
      out); `finishOnboarding(page, { celebrations: true })` keeps them, as the session test of this entry does.
168. **The first start's language follows the country: Polish in Poland, whatever language the phone is set to**
    (2026-12-15). Before, only the browser's language decided — and many Polish phones run in English, so people in
    Poland met an English app. The owner asked for the language by the user's country.
    - **The country is read on the device, never asked of a server**: the time zone (`Europe/Warsaw` is Poland's only
      zone), else the region of a preferred locale (`en-PL`). An IP lookup would send every visitor's address to a third
      party, need the network on a first start that may be offline, and break the app's promise (no backend, no
      analytics, nothing leaves the device). `src/domain/language/detect.ts` (pure, tested): `detectLanguage`,
      `countryOf`, `browserLang`, `deviceHints`.
    - **The rule**: a country whose language the app speaks decides first (only Poland: English is the fallback anyway,
      and mapping the UK or the US to English would turn Polish phones abroad English); then the browser's first
      language the app speaks (Poles abroad stay Polish); then English.
    - **The way back is on the first screen**: the welcome step's *Polski | English* switch stays, and when the app opened
      in another language than the phone's, a line in the phone's language says so — *Prefer English? Choose “English”
      above.* It applies to the first start only: a chosen language is never changed again (Settings changes it).
    - The fatal "cannot open the database" message uses the same detection.
    - e2e: every project runs in the `UTC` time zone (as CI does), so the locale alone decides in tests about something
      else; the country tests set their own zone (`Europe/Warsaw` with `en-US`, `Europe/London` with `pl-PL`,
      `Europe/Berlin` with `de-DE`). The leaderboard test reads today's date in the browser, not in Node.

## Prayers for renouncing divination (owner request, 2026-12-15)

169. **Prayers for renouncing astrology, numerology and divination join the library in both languages**
    (`*.divination-*`, tagged *Renouncing divination* / *Wyrzeczenie się wróżbiarstwa*, and `*.saint-michael`). The owner
    wrote eighteen prayers in English, with a guide to praying them, and asked to adjust them to the library's rules in both
    languages: 19 texts per language, 180 sentences each, the Polish translated sentence for sentence.
    - **The path is a set** (#144): the first ten prayers — confession, astrology, numerology, tarot and fortune-telling,
      predictions, Christ's lordship, filling and protection, family and home, removing objects, thanksgiving — are the ten
      parts of *Renouncing Divination* / *Wyrzeczenie się wróżbiarstwa*, so the library shows one card, the text page the
      path, and the summary offers *Next part*. The daily declaration and the seven other prayers (release, five steps,
      renouncing evil by one's baptism, superstition, curiosity about the occult, a clean break, who I am in Christ) stand
      alone under the same tag: each is complete in itself.
    - **The Prayer to Saint Michael the Archangel is a text of its own**, untagged, in its traditional wording (needs
      *Protection*, *Spiritual warfare*, *Traditional prayers*): the guide put it after prayer 7, whose note now points to it,
      and on its own it can be pinned and prayed daily.
    - **The library's rules, applied**: fill-ins (*[names]*, *[your name]*, *[dates, relationships, jobs, journeys]*,
      *[horoscopes / numbers / readings]*) become general words, and the note says to name them or write them into a copy
      (#132); rubrics (*Pause here*), the guide, Scripture references, the Catechism (CCC 2116) and the caution on
      exorcism (canon 1172; CDF 1985) with *talk to a priest or pastor* move to notes — the first part's note carries the
      guide; numbers leave the spoken text (the angel numbers *111*, *444* are in the note); a bulleted list becomes one
      sentence per item; the five-steps prayer's step labels are not spoken (its note lists them); *Thank you.* joins the
      sentence before it (3-word minimum). The Glory Be that ends the thanksgiving is one sentence, so it does not repeat
      the core text (#130). The Catholic addition to the baptismal renunciation (*Mother of Jesus, pray for me …*) goes to
      the note, as in #142. Isaiah 8:19 is turned into the speaker's own question; the line of Saint Ignatius of Antioch is
      said as a declaration, its source in the note (the library already names saints, #138). US spelling (*armor*,
      *Savior*).
    - **No source is named** (#134): the guide's list of websites, the ministries, teachers and courses its prayers follow,
      and the popes it named stay out; notes describe the steps instead (*in steps that many such prayers share*). A claim
      the guide sourced to a magazine (a bishops' letter) is left out, as it could not be checked.
    - **Polish**: the library's glossary (*wyrzekam się*, *w imię Jezusa*, #137), Polish book abbreviations and Polish
      Psalm numbering in notes (Ps 22,4; Ps 31,16), the traditional Polish Saint Michael prayer. Gender-neutral wording
      where it reads naturally (*moje serce szukało*, *decyzji podjętej według gwiazd*), m/f/n forms in eight sentences (#26).
    - A content test holds the series (tagged, a note on each, the set of ten) and names no source. `SEED_VERSION` 22.

## Psalms 150 and 121 as one prayer (owner request, 2026-12-23)

170. **`*.psalms-150-121`**: one library text per language, Psalm 150 then Psalm 121, fourteen lines (a verse each, line
    mode like the other psalms). English: KJV, with *LORD* as in the core psalms; Polish: UBG, the translation the course
    quotes (#164), verbatim. The heading of Psalm 121 (*A Song of degrees* / *Pieśń stopni*) is in the note, not spoken.
    `SEED_VERSION` 23.

## Data that survives the browser (owner request, 2026-12-23)

171. **Warned earlier, and a way back on the first screen.** The owner's phone lost its data after some weeks. The data
    lives in one place, the browser's storage, which a browser may clear (Safari after 7 days of use without the site;
    any browser when space runs low; the user by clearing site data). Changes: Today reminds first after 3 days, then
    weekly (was 30 days; replaces spec §13 and the 30 days of #116); it warns at once when the browser has not granted
    persistent storage, unless a backup is under a week old; *Later* is quiet for a week (`backupNotice`, pure). The first
    screen links to `/restore` (*I have a backup*), open before onboarding, since a wiped phone looks like a new one. A
    restore may now happen while the library is being seeded: `seedLibrary` marks its version only on the install it
    started on.
172. **Optional backup to the user's own Google Drive**, off by default. No server of ours, no cost: Drive API's standard
    tier; the files use the user's own Drive space.
    - **Sealed always**: the backup format of #111 with the JSON gzipped first (payload `v: 2`; ~7.5 MB → ~2.4 MB as sent), a
      password required. The device keeps a non-extractable, encrypt-only key made from it, never the password, so later
      copies need no typing and the stored key cannot open one. An older app version reports a `v: 2` file as damaged.
    - **Least access**: scope `drive.appdata` (Teleo's hidden folder, a non-sensitive scope). The access token stays in
      memory. The account's address is kept on the device, to sign in without the account list.
    - **When**: without a server Google gives no refresh token, so a copy cannot be written silently for ever. While
      signed in (about an hour) copies follow the practice, at most every ten minutes and never in the player; after
      that Today offers one tap, at most daily, when something changed.
    - **Never lose the good copy**: a new file each time; old ones go only after the new one arrived whole — the newest
      five stay, and the newest of each of six more months, so a wiped phone cannot push them out. Turning to Drive on
      such a phone lists the copies to restore before offering to make new ones; a restore from Drive goes on backing up
      with the same password.
    - **Google's script** (`accounts.google.com/gsi/client`) loads only when the user turns to the backup, or, once it is
      on, on *Your data* and with Today's reminder. The CSP names only the paths Google documents and the Drive API.
    - **Without a client id the feature is hidden** (`VITE_GOOGLE_CLIENT_ID`; docs/GOOGLE_DRIVE.md). Switching off can keep or
      delete the copies; *Delete all data* switches it off and leaves the copies on Drive.

## Copies that make themselves (owner request, 2026-12-23)

The owner asked for automatic, persistent copies on phones and computers, free, that no time-out can clear, and for files
under a known path. What browsers allow sets the limits: everything a site stores (IndexedDB, Cache, OPFS, localStorage)
is evicted together, so no second copy *inside* the browser survives an eviction. Three things do help: persistent storage
(asked for at every start, and now when the app is installed), installing on an iPhone's Home Screen (exempt from Safari's
7-day rule), and files outside the browser.

173. **Copies in the browser**, always on: a database of its own (`teleo-copies`, `src/db/copies.ts`), gzipped, at most one a
    day (refreshed hourly when something changed), the newest three and one from each of three older months. They guard
    against a damaged database, a bad update or a mistaken restore, and the screens say that they go with the browser's
    data. A newer copy never replaces one of the same day that holds more progress. *Delete all data* deletes them.
174. **Copies on the device**, switched on once, since a browser needs the user's choice (`currentDeviceMode`):
    - **`folder`** (File System Access API: Chrome and Edge on computers, Android from 132): the user picks a folder; files go
      to its subfolder **`Teleo/teleo-backup-YYYY-MM-DD.json`**. A site cannot choose the path itself, and Chrome refuses
      *Documents* or *Downloads* themselves, hence a folder inside. Plain JSON, readable by other tools; sealing with a
      password (#111) is optional and offered, because the folder may be synced. At most every ten minutes, never in the player.
    - **It overwrites and deletes only files it wrote** (`files` in the row). A browser that lost its data starts a new file
      (`-2`), so it cannot replace the good copy. The newest three and one of each of three older months stay.
    - **Never an emptied or poorer copy over a good one**: a file of today that holds more progress is left and a new one
      started; a copy begun before *Delete all data* is dropped, here and in the browser's copies.
    - **Permission** may lapse between visits where the app is not installed: the row remembers the problem and Today offers
      one tap. After a loss, `/restore` opens the folder, restores, and goes on saving there.
    - **`downloads`** (Firefox, Safari on a Mac): a gzipped file weekly; a site cannot delete old downloads. Restore reads `.gz`.
    - **`manual`** (iPhone, iPad, browsers inside other apps): no silent files there. Today's weekly reminder is now one tap
      to the share sheet (*Save to Files*), its file prepared in advance.
    - The row (`deviceBackup`, Dexie v12) holds the handle, is local only and never exported. *Delete all data* clears it and
      leaves the files.
175. **Google Drive (#172) is on hold**: the owner could not get the app through Google's verification. The code stays, hidden
    without a client id; the privacy policy and copy no longer mention it.

## Psalm 51 opens the psalm prayer (owner request, 2026-12-23)

176. **`*.psalms-51-150-121`** replaces #170's `*.psalms-150-121`, which was never published, so its key needs no migration.
    Psalm 51 (19 verses) comes first: repentance, praise, trust; 33 lines, a verse each. KJV and UBG number it alike and are
    quoted verbatim; the heading is in the note, not spoken. In Polish four verses show the speaker's gender: the masculine
    form is UBG's own wording, the feminine changes only the endings, the neutral rephrases (#26). Needs: *Repentance &
    holiness*, *Thanksgiving*, *Protection* (three at most; Scripture stays as a tag). `SEED_VERSION` 24.

## A third ribbon: protect your progress (owner request, 2026-12-24)

The owner asked for a third ribbon under the support and share ribbons, *Zabezpiecz swoje wyniki!*, that leads the user to
copies that make themselves and goes once they chose them; and for the save options to be put in order. The plan was put to
an independent critic before it was built; its findings decided the points marked *(critic)*.

177. **The protection ribbon** (`src/components/backup/BackupStrip.tsx`, rule `src/domain/backup/protection.ts`, reading
    `src/services/protection.ts`): *Zabezpiecz swoje wyniki!* / *Protect your progress!*, a vellum band washed in azure (the
    palette's protection colour) with ink words, under the share ribbon on every screen outside a session, a form and
    *Your data* (that screen is its answer).
    - **It scrolls with the page** *(critic)*: three stuck bands and the app bar would take a quarter of an iPhone's screen.
      It needs no room in `--chrome-top`.
    - **When it shows** (`protection`): only once the user has something of their own (a try, an own text or session, a
      favourite, a saved sentence, a task, a finished reading or lesson — `hasOwnData`; the seeded library is not theirs),
      something changed since the last copy outside the browser, and that copy is over 7 days old (or there is none).
      Copies that make themselves (a folder, the weekly downloads, the Drive copy) quiet it for good; a file saved by hand
      quiets it for a week, on every device *(critic)*. On an iPhone or iPad, where nothing saves by itself, that weekly
      file is the protection. In a browser inside another app the way out is a real browser.
    - **Copies that stopped** bring it back as *Kopie przestały się zapisywać*, but only with unsaved work and a day after
      the last good copy *(critic)*: where the app is not installed, a folder's permission lapses between visits as a rule.
    - **Its reading is taken when a screen opens** (`useLatchedProtection`, keyed on the path) and after the user's own
      change, never in the middle of a screen *(critic)*: the automatic copy that runs a moment after a screen opens may
      record a problem, and a band appearing then would push the page under a thumb aimed at *Start*.
    - **The weekly downloads count as automatic although nothing confirms them** *(critic)*: a browser may block a
      download no tap started. *Your data* says so and names the file to look for.
    - **Its tap opens one window** (`ProtectDialog`): the reason in one sentence (plus *this browser has not promised to
      keep them* where `persisted()` says no), then the one way for this device — choose a folder (and *Allow on every
      visit*), turn on the downloads, *Save to Files* in one tap with the Home Screen guide under it, the way out of an
      in-app browser, or the repair of stopped copies (allow again, retry, choose the folder again —
      `replaceDeviceFolder` keeps the password). The password is optional and folded. *All backup options* leads to
      *Your data*. After a success, focus goes to the screen, not to the band that went away.
178. **One word in one place.** Today's backup card keeps only the Drive copy's daily tap (#172); *due*, *unprotected* and
    *stopped* are the ribbon's. Its *Later* went with them (the ribbon has nothing to dismiss: protecting the data is how
    it goes); `backupReminderSnoozedAt` and the device row's `snoozedAt` stay readable for old data and are no longer written.
179. **Your data, in order** (`src/screens/Data`): first **Data protection** — the verdict from the same rule
    (`ProtectionVerdict`, also in Settings), the device's numbers on one line, browser storage folded; then the way that
    protects this device — **Automatic copies** (*Recommended*) where the browser can write files, **Backup file** first
    (*Recommended*) on an iPhone or iPad; then the Drive copy and the other way; then **Restore**, every way back in one
    place (undo a restore first — it is the urgent one — then a file, the Teleo folder where the browser can open one, and
    the copies in this browser, moved out of *Automatic copies*); **Delete everything** last. A button is lit only where
    something needs doing (#161): the copies' setup or repair, or the file on an iPhone with a copy due.
180. **The link preview speaks English** (amends #151). Owner request: the app is promoted to English-speaking believers,
    and a link has one preview for everyone. The Open Graph and X tags in `index.html` are English and name
    `public/og-en.jpg`, a new file name so networks that cached the Polish picture fetch the new one. `npm run og` draws
    it and its Polish twin `public/og.jpg`, kept for posts shared earlier. The preview makes no claim about where the
    voice is processed. The page title, description and the app itself are unchanged: the interface still follows its own language.

## Novenas, and time for one's own words (owner request, 2026-12-26)

181. **A place for one's own words is a sentence of the shape `[… name your request]`** (`src/domain/text/ownWords.ts`). The
    shape is the only marker: no new field, so own prayers, copies, share links and backups carry it. `[…]` stays an elision
    and `[name]` a fill-in. In the player the microphone is off for the whole moment — private words are not heard,
    transcribed, checked or stored, and the screen says so — and a clock counts up. The button *I have finished* opens after
    **30 seconds** and at **600 seconds** the prayer goes on by itself (`src/domain/session/ownWordsTimer.ts`; settings
    `ownWordsMin` 0/15/30/60 and `ownWordsMax` 120/300/600). Time is read from the clock, not counted in ticks, and waits
    under a celebration or a question. Afterwards the microphone returns to what it was, never in a hidden page. A finished
    moment counts as a sentence said; it is not in the prayer review, the recogniser's hints or the read-aloud voice.
    The splitter keeps a moment as its own sentence and the editor inserts one.
182. **Novenas** (`/novenas`): 426 novenas in Polish and English, all of the owner's list but one. Words are static files
    `public/novenas/<lang>/<id>.json` (≈ 6 MB in all, fetched when opened, cached as `teleo-novenas`, never precached); the
    index is a lazy chunk `src/content/novenas/<lang>.json`. Ids are the same in both languages and progress (table `novenas`,
    Dexie v13) is kept under them, so changing the language keeps the day. One calendar day prayed is one novena day; a missed
    day is forgiven and the next one follows; the round is counted after the last day (`src/domain/novena/progress.ts`). A
    day is a hidden text (`source: 'novena'`) said as an ordinary session. *Beginning soon* is computed, Easter and Advent
    included (`calendar.ts`). Content rules: repeated prayers are written out, references and rubrics removed, places for
    own words and for silence became moments (#181), Polish first-person sentences have gendered forms; the saints'
    biographies are not copied. The Litany of Trust novena is left out: it is a living author's text. The Hail Mary, retired
    as a library prayer (#135), is said inside novenas that contain it and is still not a library text.

## The Jesus Prayer in counts (owner request, 2026-12-26)

183. **`*.orthodox-jesus-prayer-77`, `-150` and `-333`**: the one sentence of `*.orthodox-jesus-prayer`, that many times,
    as texts of their own in both languages.
    - **Each repetition is a sentence**, not a session item with a repeat count: the player counts it, a stopped session
      resumes at it, and the whole prayer is one repetition of the text. The JSON holds the sentence once with
      `repeat: n`; `expandLibraryText` writes it out. `SEED_VERSION` 25.
    - **The limits rise from 150 to 333** so the longest fits in one session: sentences per session, repeats of an item,
      sentences per text (an own copy of the prayer must be possible) and sentences in a shared link. The achievement
      `session.long` still asks for 150.
    - The content test that refuses texts sharing half their sentences lets these four pass, by key.

## The whole Bible, checked, and the wounds of the heart (owner request, 2026-12-28)

184. **The shipped Bible is complete; the list of readings now shows it.** Both translations hold 66 books, 1,189 chapters
    and every verse. The Polish edition has 29 verse numbers fewer than the KJV (Job 38-41, Jonah 1-2, Numbers 12-13…): it
    divides chapters differently and joins some verses. Each of the 31,102 verses was matched by its words against a second
    Polish translation, and the doubtful ones were read: no content is missing. `src/content/bible.test.ts` holds the counts.
    - What looked like a gap was the labels: a short psalm often begins inside a reading (*2:11–3:7*). A book's page
      now says how many chapters or psalms it has, leads to any of them (`src/domain/bible/chapters.ts`), and names the
      ones each reading touches. **The plan of readings is unchanged**: finished readings are stored by number.
    - The printer's *THE END.* after Revelation 22:21 (KJV) is no longer part of the verse.
    - The canon stays at 66 books (#82); the deuterocanonical books stand beside it since #186.
185. **Healing the Wounds of the Heart / Uzdrowienie ran serca** (`*.heart-wounds-*`): sixty emotions, each in two sentences
    in the owner's pattern: it is given to God with its pain and its wound, and healing is taken in exchange. Every sentence
    calls on the Father, Jesus Christ and the Holy Spirit; the second also names a gift that answers the emotion. Eleven
    parts (a set, #144) group emotions that come together; `*.heart-wounds-all` says all sixty (122 sentences), so the
    duplicate test lets it share sentences with its parts. The notes name no method or author (#134) and carry the
    crisis lines where they belong. `SEED_VERSION` 26.
186. **The deuterocanonical books stand beside the 66** (owner request, 2026-12-29: "yes, add them, I prefer more"): Tobit,
    Judith, Wisdom, Sirach, Baruch (with the Letter of Jeremiah), 1–2 Maccabees, and the Greek additions to Esther (`ESG`,
    10:4–16:24) and Daniel (`DAG`: 3:24–90, 13, 14), in both languages (`DEUTEROCANON_BOOKS`).
    - **They never touch the whole Bible.** `index.json` holds them apart (`deuterocanon`, optional: a service worker may
      still serve an older index once). The 66 books, their plan of readings, the percentage and the achievements *Old
      Testament* and *Whole Bible* are unchanged, so nobody's finished challenge reopens. They count as readings and
      books, and have achievements of their own (one per book, and `bible.group.deuterocanon`).
    - **Read next** goes on through them only while the last reading was one of theirs (`continueReading`); otherwise it
      goes on through the 66 from where those were left.
    - **Texts.** English: the KJV Apocrypha (eBible.org, public domain), verse for verse the same as a second edition.
      Polish: the Wujek Bible, 1911 printing (Emendatio transcription, CC0), as the Gdańsk edition used here has none of
      these books; the page names it. Rows keep the translation id `pbg`. The KJV follows the Greek and Wujek the Latin,
      so chapters and verses differ between the languages, most of all in Tobit, Judith and Sirach.
    - **The Polish text was compared word by word with a second Wujek edition.** Lines that had slipped into another verse
      (Tobit 6, Daniel 13), a missing verse (Sirach 21:13) and evident misprints are put right in
      `scripts/deuterocanon-corrections.mts`, which fails the build if the source changes under it.
    - Not included: 1–2 Esdras and the Prayer of Manasseh (outside the Catholic canon) and the prologues of Sirach (not in
      the Polish edition).
187. **An Android in-app browser is never asked about speech** (owner's recording, 2026-12-29: the set-up opened from a
    Messenger link closed Messenger on *Next* after the third step). The fourth step mounts the speech engine, which asked
    `SpeechRecognition.available()` whether recognition runs on the device. An Android WebView has the constructor and
    no speech service, and the question ends the process: in a WebView that is the app around it, and no `catch` sees
    it. The same call ends Playwright's headless shell, where the crash was reproduced with Messenger's user agent.
    - **One gate.** `WebSpeechEngine` reads every use of the recogniser through `#ctor()`; for
      `isAndroidInAppBrowser(userAgent)` (`src/domain/install/platform.ts`: Android and any in-app browser, `; wv)`
      included) it has none, so the engine is unsupported there and nothing is constructed or asked. Chrome on the same
      phone and the iPhone in-app browsers are as before. The player and the microphone test were one tap away from the
      same crash and are covered by the same gate.
    - **The microphone step says where it works.** In an in-app browser without an engine the step is *The microphone
      waits in Chrome / Safari* with *Open in Chrome* (the `intent://` link of #140, a secondary button: *Next* stays
      the lit one, #161); the set-up can still be finished there.
    - **The set-up's buttons stay in sight** (a sticky foot, as on the summary): on a short screen the third step with
      the grammatical form under its four choices pushed *Next* under the fold.
    - The microphone step stays in the set-up: it was where the crash showed, not its cause.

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
    `experiments` (Dexie v14), in backups. Ways in: a prayer's page, a novena's page (`?novena=<id>`), the library, Today's card; the summary asks for the
    day's note. Left out: a different prayer per day, achievements, reminders of its own,
    sharing, exporting the journal, changing prayer or length mid-way, hearing or transcribing the request.

## The dream gallery (owner request, 2027-01-01)

189. **Intentions with words and photographs, kept in a gallery, usable in an experiment.** The owner found an experiment's
    one-line intention too short: it should hold formatted text with line breaks, to scroll through at the end of the
    prayer, and photographs; together they should form a *dream gallery* (*Galeria marzeń*) of single intentions, each
    usable in an experiment. So an intention is its own thing (`/dreams`): an optional **name** (else the first line names
    it), **words** up to 5000 characters kept as plain text with their line breaks (shown `pre-wrap`; no markup language —
    nothing to learn, nothing to sanitise), up to **six photographs**, and a mark **answered** with its date (owner's free
    hand: a gallery of requests is also a record of what was granted; answered ones sort last and are not offered to a new
    experiment). **Photographs are optimised before they are kept** (`src/lib/photo.ts`): turned upright, fitted within
    1280 px, written as WebP at 0.8 (JPEG where the browser cannot write WebP), a 480 px cover beside each; a picture that
    stays over 1.5 MB as a data URL is tried lighter and then refused. They are stored as **data URLs in IndexedDB**
    (tables `intentions`, `intentionPhotos`, Dexie v15), not as Blobs: the whole backup pipeline is JSON (export, restore
    point, the browser's own copies, folder copies), so a string travels through all of it unchanged, and Safari's history
    with Blobs in IndexedDB is avoided. The price is size — about 150–250 kB a photograph in every copy — which the two
    limits bound (six per intention, 1280 px). A backup file is not trusted: the validator and the service let in only
    `data:image/webp|jpeg;base64,…` of a bounded length, so nothing else ever reaches an `<img>`. The gallery's list reads
    rows only (each carries its cover); full pictures are read where one intention is shown.
    **In an experiment** the intention is a link (`intentionId`) plus its name kept in the row (`intention`, the closing
    moment's sentence, and what remains if the intention is deleted). Words typed in the experiment's form become a gallery
    intention, so there is one place to edit and to add photographs; the form can also take one from the gallery, and an
    intention's page starts an experiment (`?intention=<id>`). Every own-words moment of an experiment's run — the closing
    one and a novena's own — shows the words and photographs under the prompt, in the player's scrolling area; a tap opens
    a photograph whole. The experiment's page shows the first lines only, so the day's prayer stays in reach. Nothing of
    this leaves the device. Left out: rich text, reordering photographs (remove and add again), sharing an intention,
    captions, video.

## A request inside a library prayer, and a prayer against every curse (owner request, 2027-01-02)

190. **A library prayer may stop for one's own words.** The owner gave a prayer of thanks for the angels that turns to the
    guardian angel and names what one struggles with (`*.guardian-angel-request`). Until now a builtin sentence held no
    bracket at all (#132: a fill-in cannot be checked by ear and belongs in the note); moments for own words (#181) lived
    only in novenas and own prayers. The rule is now the novenas' rule: no fill-ins, but a sentence that *is* a moment
    (`[… prompt]`, `isOwnWords`) is allowed — the microphone stops, the clock runs, nothing is heard. An experiment adds no
    closing moment to such a prayer (#188), so nine days with one request need no novena file: a nine-day experiment from
    the prayer's page is that novena. A prayer's picture and film skip the moment (`PrayerShare`); the words sent as text
    keep it. The owner's second text, `*.breaking-every-curse`, follows the library's rules: chapter and verse moved out of
    the sentences into the note (Galatians 3:13, Romans 10:10, Deuteronomy 28), the long list of spirits said in four
    sentences, the doubled lines of the pasted text said once, Polish first-person sentences in three forms; the note says
    that the commands are for spirits, never against people. `SEED_VERSION` 27.
