# Prayer sets, faster search, gentle checking and the prayer review — design

Owner request (2026-12-05), away from the machine, "free hand, pick recommended":

> Debounce the search. Link the prayers that were split into parts for their size, so I can move between the parts
> easily; give the filters a special marker so a set is grouped in one list and I can quickly pick the next part.
> Improve the search if you can. Read the voice better and pass 60 %. Words I add of my own between the words must not
> count as a mistake. Judge whether all the words were said, in order; perfectionism hurts while praying, so show
> where I slipped at the end of the whole prayer — what I said, with the mistakes marked — and keep the last five
> repetitions of each prayer, the oldest dropped.

Decision records: DECISIONS #144–#148.

## What was there

- **Search** (#130): the box wrote the URL on every keystroke and the whole library (~470 texts per language) was
  re-ranked each time; title, need labels, tags and words were searched, digits dropped, no typo tolerance.
- **Parts**: long pages of the prayer points (#143) became one text per session — 23 sets, 2 to 21 parts — linked only by
  a title prefix (*Against Witchcraft: …*) and a note line (*Session 3 of 15*). The library listed every part as its own
  card; the text page offered nothing to go on.
- **Checking** (#133): gentle (60 %, the default) forgave words left out but **any word added failed the try**
  (`rejectReason`: `extra > 0`), so a word of one's own, or a recogniser that heard one word as two, sent the speaker
  back. The verdict of a failed try is drawn on the sentence; an accepted one moves on silently.
- **Recognition**: Web Speech with three alternatives, on-device when installed; no contextual biasing.
- **After the prayer**: the summary shows counts; attempts keep their transcripts (when *Save transcripts* is on), but
  nothing shows what was said.

## Decisions

### Sets (#144)
- A **set** is a page of the prayer points split into parts: `set: { key, title, part, parts }` on each part, in the
  content (written by the build script; the set title is the shared title prefix, *Against Witchcraft* / *Przeciw
  czarom*), copied onto the text row by the seed (`SEED_VERSION` 17), optional in backups, never copied to an own copy.
- **Text page**: a strip under the header — *Part 3 of 14 · Against Witchcraft* — with previous/next buttons and every
  part listed (said ones ticked), the way back kept.
- **Summary**: after a part said on its own, the main action is **Next part** (as *Next reading* for the Bible).
- **Library**: the parts of a set are **one card** (stack icon, *14 parts*, how many said, *Next: part 4*), its
  parts listed in order inside; while searching or filtering it shows the parts that answer, open. A chip **In parts**
  (`?sets=1`) next to *Filters* lists the sets only. The status line still counts texts.
- **Related texts** skip the text's own set and take one part per other set (variety; the set strip lists the rest).
- **Session builder's picker**: a set's parts stay together in part order, each marked *Part 3/14*.

### Search (#145)
- The box keeps what is typed and writes the URL 250 ms after the last key (at once on Enter or clear); ranking reads
  a deferred value, so typing never waits for the list. The picker debounces the same way.
- Indexed also: the **note** (weight below the words) and **digits** in titles and notes (*Psalm 91*, *Isaiah 54*).
- **One typo forgiven**: a query word of five letters or more that starts no word of a text may match a word one edit
  away (two from nine letters) in a title, need label or tag, at a third of the weight — an exact match always ranks first.
- Sets group the results (above).

### Gentle checking forgives words of one's own (#146, refines #133)
- Gentle: **words added between the words do not fail a try**; the try needs 60 % of the sentence's words said in
  order. Unlimited additions would let any long talk pass a short sentence, so a try may hold up to as many added words
  as the sentence has (at least six); beyond that it fails as before (*extra*). Strict keeps every rule of #133.
- Gentle, Polish: **another form of the same word counts as said** — two words of five letters or more sharing their
  first letters (at least four, and 70 % of the shorter) and differing in length by at most three (*Jezusa*/*Jezusie*,
  *duchowego*/*duchowym*). The review marks such a word as said differently.
- Live mode reads the same rule: a prefix may hold the added words (its search reaches as far as the allowance), and
  the overflow rejection waits for the allowance too.
- While praying the player still says nothing about an accepted sentence; the review comes at the end.

### Reading the voice better (#147)
- Five recognition alternatives instead of three (the matcher picks the best).
- **Contextual biasing** where the browser offers it (`SpeechRecognition.phrases`, on-device recognition only): the
  sentence to say and the next ones, plus their longer words, are boosted. A recogniser that answers
  `phrases-not-supported` is started again without them, and the engine stops offering them for the rest of the page.
- Recognition errors that the matcher can absorb are absorbed: added words (#146), inflected forms (#146).

### The prayer review, last five kept (#148)
- When a whole text has been said in a session (every sentence accepted or skipped), a **recitation** is kept:
  each sentence as it was written, what was heard on its last try, its coverage, tries and whether it was skipped.
  Only with *Save transcripts* on (it is what was said); never for Bible readings.
- **Five per text**: writing the sixth drops the oldest. New table `recitations` (Dexie v8), in backups (optional for
  old files) and restore points.
- **Shown**: on the session summary (*How it went*, one per text said, the first open), and on the text page (*Your
  last five times*). Each sentence is drawn from what was heard: words said, words said differently (dotted), words
  missed (struck, in the place they belong), words misheard (*→ said*), and **added words in grey, not as mistakes**.
  A toggle shows only the sentences with a slip; a line counts them.
- With *Save transcripts* off, the sections say that reviews need it, with a link to the setting.

## Shape

- `src/domain/text/sets.ts` — `setNeighbours`, `partsOfSet`, `groupBySet`, `continuePart`, `partTopic`.
- `src/domain/text/librarySearch.ts` — `note` field, digits, one-typo fallback (`fuzzyHit`) on title, labels and tags.
- `src/hooks/useDebouncedValue.ts`; `SearchField` with a draft and `debounceMs`.
- `src/components/SetCard.tsx`, `src/screens/TextDetail/SetStrip.tsx`, `src/screens/TextDetail/Recitations.tsx`,
  `src/components/review/RecitationReview.tsx`.
- Matcher: `EvaluateOptions.gentle`, `extraAllowance(sourceWords)`, `alignmentTable(…, { inflections })`.
- `src/domain/session/recitation.ts` (pure: what a block's entries keep; how a sentence is reviewed);
  `src/services/recitations.ts` (write + prune, inside `recordAttempt` / `skipEntry`).
- Strings under `sets.*`, `review.*`, `library.multiPart` (PL + EN).
