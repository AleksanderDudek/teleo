/*
 * The only markup a course paragraph knows: `**bold**` and `*italic*` (DECISIONS #163). Pure module.
 */

export interface InlineRun {
  text: string
  bold?: boolean
  italic?: boolean
}

/**
 * Splits a paragraph into runs of plain, bold and italic text. A mark left open is read as the plain character,
 * so a stray asterisk never swallows the rest of the paragraph.
 */
export function inlineMarks(paragraph: string): InlineRun[] {
  const runs: InlineRun[] = []
  // Like Markdown, a mark hugs its words: `**word**`, never `* word *`.
  const pattern = /\*\*(?=[^\s*])(.+?)(?<=[^\s*])\*\*|\*(?=[^\s*])([^*]*?[^\s*])\*/gu
  let at = 0
  for (const match of paragraph.matchAll(pattern)) {
    const start = match.index ?? 0
    if (start > at) runs.push({ text: paragraph.slice(at, start) })
    if (match[1] !== undefined) runs.push({ text: match[1], bold: true })
    else if (match[2] !== undefined) runs.push({ text: match[2], italic: true })
    at = start + match[0].length
  }
  if (at < paragraph.length) runs.push({ text: paragraph.slice(at) })
  return runs
}
