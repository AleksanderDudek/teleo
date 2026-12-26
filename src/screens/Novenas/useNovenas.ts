import type { TFunction } from 'i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { loadNovenaIndex } from '@/content/novenas'
import { db } from '@/db/schema'
import type { NovenaRow } from '@/db/types'
import type { NovenaEntry, NovenaFile } from '@/domain/novena/types'
import { dayKeyFor } from '@/domain/time/dayKey'
import type { DayKey, Lang } from '@/domain/types'
import { loadNovena } from '@/services/novenas'
import { useAppSettings } from '@/stores/settings'

const TODAY_CHECK_MS = 60_000

/** The current day, kept true while the screen stays open past the day's start. */
export function useToday(): DayKey {
  const { dayStartHour } = useAppSettings()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), TODAY_CHECK_MS)
    return () => window.clearInterval(id)
  }, [])
  return dayKeyFor(now, dayStartHour)
}

interface Loaded<T> {
  data?: T
  error: boolean
}

/** Loads by key; what was loaded for another key is never shown. */
function useLoaded<T>(key: string | null, load: () => Promise<T>): Loaded<T> {
  const [state, setState] = useState<{ key: string | null } & Loaded<T>>({ key: null, error: false })
  useEffect(() => {
    if (key === null) return
    let live = true
    load().then(
      (data) => live && setState({ key, data, error: false }),
      () => live && setState({ key, error: true }),
    )
    return () => {
      live = false
    }
    // `load` is made anew on every render; the key says what it loads.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state.key === key ? state : { error: false }
}

export const useNovenaIndex = (lang: Lang, enabled = true): Loaded<NovenaEntry[]> =>
  useLoaded(enabled ? lang : null, () => loadNovenaIndex(lang))

export const useNovenaFile = (lang: Lang, id: string | undefined): Loaded<NovenaFile> =>
  useLoaded(id === undefined ? null : `${lang}/${id}`, () => loadNovena(lang, id!))

export const useNovenaRows = (): NovenaRow[] | undefined => useLiveQuery(() => db.novenas.toArray(), [])

/** "Novena to St. Jude · day 3": the name of a day in the player, the summary and the history. */
export const novenaDayTitle = (t: TFunction, title: string, day: number): string => t('novena.dayTitle', { title, day })
