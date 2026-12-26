# Novenas and moments for one's own words

## Goal
1. The novenas of the owner's list, prayed one day at a time, in Polish and English.
2. Where a prayer leaves room for one's own words, a timer: at least 30 s, at most 600 s, with a button to finish sooner.

## Own words
- A moment is a sentence of the shape `[… name your request]` (`...` works too). The shape is the only marker, so own
  prayers, copies, share links and backups carry it without a schema change. A plain `[fill-in]` is not a moment.
- The splitter keeps a moment as a sentence of its own; the editor can insert one and does not warn about its length.
- Player: the microphone is off for the whole moment (nothing is heard, transcribed or stored). The button opens after the
  minimum; at the maximum a chime sounds and the prayer goes on by itself. The time waits while a celebration is shown.
  Afterwards the microphone returns to the state it was in, never in a hidden page.
- Settings: shortest time 0 / 15 / 30 / 60 s (30), longest 120 / 300 / 600 s (600).
- A finished moment counts as a sentence said. It is not in the prayer review's slips, the recogniser's hints or the
  read-aloud voice.

## Novenas
- Texts are static files `public/novenas/<lang>/<id>.json`, fetched when opened and cached by the service worker; the index
  is a lazy chunk. An id is the same in both languages, so progress survives a change of language.
- One calendar day prayed = one novena day. Praying again the same day does not advance. A missed day is forgiven: the
  next day follows. After the last day the round is counted and the novena can start again.
- A day is materialised as a hidden text (`source: 'novena'`) and said as an ordinary session.
- Screens: `/novenas` (in progress, starting soon, search, all), `/novenas/:id`; a card on Today while one is in progress.
- "Starting soon" is computed from fixed dates, Easter and Advent.

## Not done
- Saints' biographies are not copied. The Litany of Trust novena is left out (a living author's text).
