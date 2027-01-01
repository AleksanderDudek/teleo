import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NOTE_MAX } from '@/domain/experiment/rules'
import type { DayKey } from '@/domain/types'
import { saveExperimentNote } from '@/services/experiments'
import { protectionChanged } from '@/hooks/useProtection'

const SAVE_AFTER_MS = 600

/** One day's note: saved by itself shortly after the last keystroke, and when the field is left. */
export function DayNote({ experimentId, day, number, initial, label }: { experimentId: string; day: DayKey; number: number; initial: string; label?: string }) {
  const { t } = useTranslation()
  const [value, setValue] = useState(initial)
  const [saved, setSaved] = useState(false)
  const pending = useRef<number | undefined>(undefined)
  const latest = useRef(initial)

  const save = async () => {
    window.clearTimeout(pending.current)
    pending.current = undefined
    await saveExperimentNote(experimentId, day, latest.current)
    protectionChanged()
    setSaved(true)
  }
  // A note typed just before leaving the screen is not lost.
  useEffect(
    () => () => {
      if (pending.current !== undefined) {
        window.clearTimeout(pending.current)
        void saveExperimentNote(experimentId, day, latest.current)
      }
    },
    [experimentId, day],
  )

  return (
    <label className="block">
      <span className={label ? 'mb-2 block font-medium' : 'sr-only'}>{label ?? t('experiment.noteLabel', { day: number })}</span>
      <textarea
        data-testid={`experiment-note-${number}`}
        value={value}
        maxLength={NOTE_MAX}
        rows={3}
        placeholder={t('experiment.notePlaceholder')}
        onChange={(event) => {
          latest.current = event.target.value
          setValue(event.target.value)
          setSaved(false)
          window.clearTimeout(pending.current)
          pending.current = window.setTimeout(() => void save(), SAVE_AFTER_MS)
        }}
        onBlur={() => pending.current !== undefined && void save()}
        className="w-full rounded-2xl border border-line-strong bg-surface px-4 py-3 text-base leading-snug"
      />
      <span aria-live="polite" className="mt-1 block h-5 text-xs text-ink-faint">
        {saved ? t('experiment.noteSaved') : ''}
      </span>
    </label>
  )
}
