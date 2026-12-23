/** A copy kept in the user's cloud, as the cloud lists it. */
export interface CloudCopy {
  id: string
  /** When the cloud received it (its clock, not the device's). */
  createdAt: number
  size: number
}

/** The newest copies kept whatever their age. */
export const KEEP_RECENT = 5
/** Beyond those, the newest copy of each of this many months. */
export const KEEP_MONTHS = 6

const monthOf = (ms: number) => new Date(ms).toISOString().slice(0, 7)

/**
 * The copies to delete after a new one is stored (DECISIONS #172). The monthly ones are the safety net: a phone that lost
 * its data and backs up its empty state again and again must not push the good copies out within a week.
 */
export function copiesToDelete<T extends CloudCopy>(copies: readonly T[], keepRecent = KEEP_RECENT, keepMonths = KEEP_MONTHS): T[] {
  const older = copies.toSorted((a, b) => b.createdAt - a.createdAt).slice(keepRecent)
  const months = new Set<string>()
  return older.filter(({ createdAt }) => {
    const month = monthOf(createdAt)
    if (months.has(month) || months.size >= keepMonths) return true
    months.add(month)
    return false
  })
}
