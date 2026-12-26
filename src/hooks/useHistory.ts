import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/schema'
import type { SessionRun, TextItem } from '@/db/types'
import { historyTotals, runHistoryRow, saidText, wasTried, type HistoryRow, type HistoryTotals } from '@/domain/session/history'
import { dayKeyFor } from '@/domain/time/dayKey'

export interface HistoryText {
  title: string
  /** Where the history links it: Bible readings and lesson prayers are hidden texts, not in the library. */
  to: string
}

/** A said text's place: its library page, the Bible challenge, its course lesson (DECISIONS #163) or its novena (#182). */
export function historyTextLink(text: Pick<TextItem, 'id' | 'source' | 'course' | 'novena'>): string {
  if (text.source === 'bible') return '/bible'
  if (text.course) return `/course/${text.course.lesson}`
  if (text.novena) return `/novenas/${encodeURIComponent(text.novena.id)}`
  return `/library/${encodeURIComponent(text.id)}`
}

export interface HistoryData {
  rows: HistoryRow[]
  /** Runs in all (the rows are the newest `limit`). */
  count: number
  totals: HistoryTotals
  texts: Map<string, HistoryText>
  /** Title of the text behind each task a listed run was started from. */
  tasks: Map<string, string>
}

/**
 * The newest `limit` runs with what they were about, kept live. With `textId`, one text's history (DECISIONS #129):
 * only runs in which it was said, counting its own sentences.
 */
export function useHistory(limit: number, dayStartHour: number, textId?: string): HistoryData | undefined {
  return useLiveQuery(async () => {
    const today = dayKeyFor(Date.now(), dayStartHour)
    const listed = (run: SessionRun) => wasTried(run) && (textId === undefined || saidText(run, textId))
    // The totals walk every run but keep three numbers of each (a long Bible history is heavy to hold whole).
    const totalsOf: Array<Pick<HistoryRow, 'dayKey' | 'durationMs' | 'accepted'>> = []
    const [newest] = await Promise.all([
      db.sessionRuns.orderBy('startedAt').reverse().filter(listed).limit(limit).toArray(),
      db.sessionRuns.each((run) => {
        if (!listed(run)) return
        const { dayKey, durationMs, accepted } = runHistoryRow(run, textId)
        totalsOf.push({ dayKey, durationMs, accepted })
      }),
    ])
    const count = totalsOf.length
    const rows = newest.map((run) => runHistoryRow(run, textId))
    const textIds = new Set(rows.flatMap((row) => row.textIds))
    const taskIds = [...new Set(rows.flatMap((row) => (row.taskId ? [row.taskId] : [])))]
    const tasksById = new Map((await db.tasks.bulkGet(taskIds)).flatMap((task) => (task ? [[task.id, task] as const] : [])))
    for (const task of tasksById.values()) textIds.add(task.textId)
    const texts = new Map<string, HistoryText>()
    for (const text of await db.texts.bulkGet([...textIds])) if (text) texts.set(text.id, { title: text.title, to: historyTextLink(text) })
    const tasks = new Map([...tasksById].map(([id, task]) => [id, texts.get(task.textId)?.title ?? '']))
    return { rows, count, totals: historyTotals(totalsOf, today), texts, tasks }
  }, [limit, dayStartHour, textId])
}
