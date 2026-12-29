/** A reading as shipped: `[fromChapter, fromVerse, toChapter, toVerse, words]`. */
type Reading = readonly [number, number, number, number, number]

/**
 * Where each chapter begins: the chapter's number and the index of the reading that holds its first verse. Readings run
 * on across short chapters (DECISIONS #83), so a chapter may begin in the middle of one: the list of readings alone
 * can look as if chapters were missing (DECISIONS #184). The additions to Esther and Daniel begin inside a chapter: the
 * first reading leads to that chapter all the same.
 */
export function chapterStarts(readings: readonly Reading[]): Array<{ chapter: number; reading: number }> {
  const starts: Array<{ chapter: number; reading: number }> = []
  readings.forEach(([fromChapter, fromVerse, toChapter], reading) => {
    for (let chapter = fromVerse === 1 || reading === 0 ? fromChapter : fromChapter + 1; chapter <= toChapter; chapter++) starts.push({ chapter, reading })
  })
  return starts
}
