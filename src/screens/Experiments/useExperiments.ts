import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/schema'
import type { ExperimentRow } from '@/db/types'
import type { Lang } from '@/domain/types'

/** The experiments of this language, newest first (one language at a time, DECISIONS #92). */
export const useExperiments = (lang: Lang): ExperimentRow[] | undefined =>
  useLiveQuery(async () => (await db.experiments.toArray()).filter((row) => row.lang === lang).sort((a, b) => b.createdAt - a.createdAt), [lang])

export const useExperiment = (id: string): ExperimentRow | null | undefined =>
  useLiveQuery(async () => (await db.experiments.get(id)) ?? null, [id])
