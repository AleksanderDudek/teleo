import { useEffect, useRef, useState } from 'react'
import { Icon } from '@/components/icons/Icon'
import { chipClass } from '@/components/ui/chipClasses'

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
  /** Enter pressed on a non-empty box: the search is meant (remembered as a recent one). */
  onCommit?: (query: string) => void
  /**
   * Searches made before (DECISIONS #161), offered as chips while the box is focused and empty; a chip fills the box
   * and searches at once.
   */
  recent?: { items: readonly string[]; label: string; clearLabel: string; onClear: () => void }
}

const HIDE_DELAY_MS = 250

/** 48px pill search input with a leading magnifier. */
export function SearchField({ value, onChange, label, placeholder, debounceMs = 0, onCommit, recent }: SearchFieldProps) {
  const [draft, setDraft] = useState(value)
  const [focused, setFocused] = useState(false)
  const wrapper = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  /** A chip is being pressed: a blur it causes (Safari does not focus a tapped button) must not hide it mid-tap. */
  const pressing = useRef(false)
  /**
   * Leaving the box hides the recent searches a moment later, not at once: hidden at once, everything under them would
   * jump up between the press and the release of a tap on a filter chip, and the tap would miss.
   */
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(hideTimer.current), [])
  const hideSoon = () => {
    clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => setFocused(false), HIDE_DELAY_MS)
  }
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

  const showRecent = focused && draft === '' && recent !== undefined && recent.items.length > 0
  // Keeps the focus in the box where the browser allows it; `pressing` covers the browsers that blur anyway.
  const release = () => {
    if (!pressing.current) return
    pressing.current = false
    if (!wrapper.current?.contains(document.activeElement)) hideSoon()
  }
  const chipPress = {
    onPointerDown: () => {
      pressing.current = true
      // A press that never becomes a click (dragged away): let go a moment after the finger lifts.
      document.addEventListener('pointerup', () => setTimeout(release, 300), { once: true })
    },
    onMouseDown: (event: { preventDefault: () => void }) => event.preventDefault(),
    onPointerCancel: release,
  }
  /** After a chip: back to the box, so the keyboard stays and focus is not lost with the chip. */
  const done = () => {
    pressing.current = false
    input.current?.focus()
  }

  return (
    <div
      ref={wrapper}
      onFocus={() => {
        clearTimeout(hideTimer.current)
        setFocused(true)
      }}
      onBlur={(event) => {
        if (pressing.current) return
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) hideSoon()
      }}
    >
      <label className="relative block">
        <span className="sr-only">{label}</span>
        <Icon name="magnifying-glass" size={16} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-faint" />
        <input
          ref={input}
          type="search"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value)
            if (debounceMs === 0) handOn(e.target.value)
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            handOn(draft)
            if (draft.trim()) onCommit?.(draft)
          }}
          placeholder={placeholder}
          className="h-12 w-full rounded-full border border-line bg-surface pr-4 pl-11 text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none focus-visible:outline-2 focus-visible:outline-gold"
        />
      </label>
      {showRecent && (
        <div className="chip-row mt-2 items-center" role="group" aria-label={recent.label}>
          <span className="shrink-0 text-xs font-semibold tracking-wide text-ink-soft uppercase" aria-hidden>
            {recent.label}
          </span>
          {recent.items.map((item) => (
            <button
              key={item}
              type="button"
              className={chipClass(false)}
              {...chipPress}
              onClick={() => {
                setDraft(item)
                handOn(item)
                onCommit?.(item)
                done()
              }}
            >
              <Icon name="clock-counter-clockwise" size={14} />
              {item}
            </button>
          ))}
          <button
            type="button"
            className="relative shrink-0 px-2 text-sm font-semibold text-ink-soft underline-offset-4 before:absolute before:-inset-y-3 before:inset-x-0 before:content-[''] hover:underline"
            {...chipPress}
            onClick={() => {
              recent.onClear()
              done()
            }}
          >
            {recent.clearLabel}
          </button>
        </div>
      )}
    </div>
  )
}
