# Sharing prayers, the share-the-app banner and media for social networks — design

Owner request (2026-12-07, owner away, "free hand"): make every prayer visibly shareable; add a share prompt under the
support banner, as idznamiasto.pl does ("Wyślij znajomym…", one *Poleć*/*Udostępnij* button, "Film i opis są gotowe");
add dedicated videos and images for the social networks.

Constraints: no backend, no paid services, no analytics. Everything is made on the device.

## 1. A prayer travels as a link (DECISIONS #149)

- **Library prayers** (builtin): `#/p?k=<builtinKey>`. Short, stable across releases (renamed keys are mapped by
  `renamed.ts`), the recipient's own copy of the prayer opens — in their grammatical form.
- **Own prayers**: the content travels in the link, `#/p?t=<code>`: JSON `{ v, title, lang, type, splitMode, sentences,
  needs?, note? }` → UTF-8 → `deflate-raw` (CompressionStream; plain JSON where it is missing, told apart by the
  first letter) → base64url. Decoded strictly (same limits as the editor: 120-character title, 150 sentences of at most
  80 words); anything else is "this link is damaged". The hash is never sent to a server, so a shared prayer goes only
  where the user sends it. Past 12,000 characters the link is not offered; the text of the prayer is.
- **Bible readings** are not shared (hidden texts made when a reading starts, read once); the sheet is offered for
  library and own prayers only (`isShareable`).
- **Screen `/p`** (open before onboarding, like `/friend`): the prayer itself — title, note, every sentence — with
  - a library prayer the recipient already has → straight to its page;
  - an own prayer → *Add to my prayers* (an own text; the same title and words already there → that one opens);
  - a first-time visitor → *Start with Teleo*: onboarding, then back to the prayer.

## 2. The share sheet of a prayer

On the prayer's page: **Share** in the action row and a share icon in the sticky bar once the row has scrolled away.
On the summary of a session of one prayer: *Share this prayer* next to the result card. The sheet offers:

1. **Send the link** — the system share sheet (`title`, a one-line invitation, `url`); without one: copy + direct links
   (WhatsApp, Telegram, Facebook, X, e-mail).
2. **Send the words** — the whole prayer as text, the link at the end.
3. **A picture** and **a film** for the networks (below), each shared as a file or downloaded.

## 3. Media for the networks (DECISIONS #150)

Drawn on a canvas in the "gilded icon" style (vellum, gilt double rule, serif type, Teleo mark, the app address):

| Format  | Size        | For                                                        |
|---------|-------------|------------------------------------------------------------|
| story   | 1080 × 1920 | Stories, Reels, TikTok, Shorts, WhatsApp Status (9:16)      |
| post    | 1080 × 1350 | Instagram and Facebook feed (4:5)                          |
| square  | 1080 × 1080 | any feed, messengers (1:1)                                 |
| wide    | 1600 × 900  | X, YouTube, LinkedIn, Facebook links (16:9)                 |

- **Pictures** (PNG): title, the sentences that fit (font scaled down to a floor, then "…" and *the whole prayer in
  Teleo*), the address.
- **Films** (story and post): the title, then each sentence lit word by word at a speaking pace — what Teleo does while
  one prays — then the address. Sentence time follows its length (3–8 s), at most 60 s in all (the rest: "…the whole
  prayer in Teleo"). MP4/H.264 through WebCodecs and Mediabunny (lazy chunk, MPL-2.0), WebM/VP9 where H.264 cannot be
  encoded; no film option where neither can. Silent: the networks add their own music.
- Layout and timing are pure (`src/domain/share/media.ts`, measured through an injected function) and unit-tested.

## 4. Share the app (DECISIONS #151)

- **Banner under the support window** on the five main screens: *Send Teleo to friends* — "The more of us pray aloud,
  the more good there is. Teleo is free, with no ads and no account: a link is enough. The film and the description
  are ready." **Recommend Teleo** (system share: invitation + address) and **Ready materials** → a sheet with the
  promo film (story, post), the four pictures and the description with hashtags (copy). All drawn in the interface
  language, with the Guardian.
- **Link previews**: Open Graph and Twitter card tags in `index.html`, `public/og.jpg` 1200 × 630 rendered from the same
  drawing code by `npm run og` (Playwright + Vite), kept out of the precache.

## Testing

Unit: link codec (round trip, limits, damaged codes), layout and timeline. Services: adding a shared prayer (dedupe).
e2e (`e2e/share.spec.ts`): `/p?k=` opens the prayer, `/p?t=` adds an own prayer once and re-shares it packed, a
damaged link, a first visit through onboarding and back, pictures in their sizes, a film (Chromium), the banner and its
kit, the summary's *Share this prayer*. `npm run og -- --preview <folder>` draws every format for a look by eye.
