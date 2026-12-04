import { useEffect, useRef, useState } from 'react'
import { Icon } from '@/components/icons/Icon'

interface SearchFieldProps {
  value: string
  onChange: (value: string) => void
  label: string
  placeholder?: string
  /**
   * Hands what is typed on this long after the last key (DECISIONS #145): the box answers every key at once, the list
   * behind it is ranked once the typing stops. Enter and an emptied box hand it on at once. 0: on every key.
   */
  debounceMs?: number
}

/** 48px pill search input with a leading magnifier. */
export function SearchField({ value, onChange, label, placeholder, debounceMs = 0 }: SearchFieldProps) {
  const [draft, setDraft] = useState(value)
  /** The last value handed on, or taken from outside. */
  const [handedOn, setHandedOn] = useState(value)
  /** The last `value` seen: a new one that is not our own coming back is a change from outside, and replaces the draft. */
  const [received, setReceived] = useState(value)
  if (value !== received) {
    setReceived(value)
    if (value !== handedOn) {
      setHandedOn(value)
      setDraft(value)
    }
  }

  // The latest callback, without restarting the wait when the parent renders again.
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  })

  const handOn = (next: string) => {
    if (next === handedOn) return
    setHandedOn(next)
    onChangeRef.current(next)
  }

  useEffect(() => {
    if (draft === handedOn) return
    const timer = setTimeout(
      () => {
        setHandedOn(draft)
        onChangeRef.current(draft)
      },
      draft === '' ? 0 : debounceMs,
    )
    return () => clearTimeout(timer)
  }, [draft, handedOn, debounceMs])

  return (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <Icon name="magnifying-glass" size={16} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-faint" />
      <input
        type="search"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value)
          if (debounceMs === 0) handOn(e.target.value)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') handOn(draft)
        }}
        placeholder={placeholder}
        className="h-12 w-full rounded-full border border-line bg-surface pr-4 pl-11 text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none focus-visible:outline-2 focus-visible:outline-gold"
      />
    </label>
  )
}
