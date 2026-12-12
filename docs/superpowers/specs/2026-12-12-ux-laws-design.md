# UX laws pass — design (owner request, 2026-12-12)

The owner sent a list of UX laws (proximity, similarity and common region, Von Restorff, aesthetic-usability,
cognitive load and progressive disclosure, Hick, Miller, recognition over recall, Jakob, Fitts, serial position,
Zeigarnik and peak-end, social proof) and asked to apply them wherever they make sense, keeping every feature, with a
free hand. The app was walked at 390 px (English, light theme) on a fresh install and after a first session.

Already in good shape (DECISIONS #128 and later): one hero *Start* on Today, the session player (one 80 px microphone,
nothing else loud), 44 px targets, onboarding (one choice per step, progress dots, *Skip setup*), library search with
need chips and *Start here*, folded progress on a text page.

Kept on purpose: the support ribbon, the share ribbon, the support window and the share-the-app banner (owner's
choices, #128, #151, #153). No invented numbers: Teleo has no server, so the only social proof it can show is real —
friends' cards that came through links (#leaderboard).

## Changes

1. **Text page: one loud action, the others alike** (Von Restorff, Fitts, similarity). *Say it now* spans the
   width; *From memory*, *Daily task*, *Share* and *More* sit under it as equal tiles (icon over label) in one row,
   instead of five buttons of three styles wrapping over three ragged rows.
2. **Text page order** (proximity, serial position): the text, its review, then *your progress* and *history*
   (about this text), then needs, tags and the built-in note, and *More for this need* last — the way out comes at the
   end, not between the text and its own progress.
3. **Summary: the peak right after the result** (peak-end). New achievements move up under the numbers (and the
   tasks this session advanced); the review and the share card follow. The goal ring says what is left: *8 more
   sentences to today's goal* or *Today's goal reached*.
4. **One lit button per list screen** (Von Restorff, Hick). Sessions: the *Resume* card, or else the first card's
   *Start*, is the primary; other cards' *Start* are secondary. *New session* / *New text* / *New task* in the
   headers become secondary — creating is not the main job of those screens.
5. **Today does not offer the same session twice** (Hick). *Pinned sessions* leaves out the session that *Start*
   already starts; with nothing left, the heading goes too.
6. **Today: continue a prayer in parts** (Zeigarnik). The prayer in parts said most recently, whose next part is not
   said yet, gets a *Continue* card: its title, *part 3 of 7 next* and a progress bar; tap opens the part.
7. **Today: friends this week** (social proof, real signals only). With at least one friend's card, a small card
   lists the week's top three (you included) with their figures and points and links to the leaderboard.
8. **Progress: almost there** (Zeigarnik, goal gradient, Miller). Above the achievement categories, the three locked
   achievements closest to unlocking (by share done, more than 0) with their bars. The categories all start folded
   (the streak list no longer opens ten locked rows).
9. **Settings map and disclosure** (Miller, recognition over recall, progressive disclosure). A row of section chips
   under the title jumps to *Daily practice, Reminders, Appearance, Speech, Content, Character, Backup, Privacy*.
   In *Speech*, the everyday choices come first (how we check, live listening, transcripts, microphone test); the
   recognition engine and offline Whisper fold into *Recognition engine* (its summary names the current engine),
   open when Whisper is chosen or when a link asks for `?section=engine` (the "no speech engine" help links there).
10. **Library: recent searches** (recognition over recall). Focusing an empty search box shows up to five recent
    searches as chips (per interface language) with *Clear*. A search is remembered when Enter is pressed or a result
    is opened. Kept only on this device (`localStorage`), never in a backup, removed by *Delete all data*.

## Tests

- Pure rules, unit-tested: `setToContinue` (sets), `closestAchievements` (gamification), `rememberSearch` and
  `parseRecentSearches` (library recent searches), `boardTop` (friends' board); the device store and the search box's
  recent chips in DOM tests.
- e2e (`e2e/ux.spec.ts`): pinned de-duplication and the friends card on Today, the text page's tiles and order, recent
  searches, the Settings map and engine fold, the summary order and goal line. The Whisper spec opens
  `?section=engine`; the tasks spec follows the shorter *Codzienne zadanie* tile.
