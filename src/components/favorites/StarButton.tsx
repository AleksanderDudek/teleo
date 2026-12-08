import { Icon } from '@/components/icons/Icon'
import { cn } from '@/lib/cn'

interface StarButtonProps {
  /** Starred now: a solid gold star; otherwise an outline. */
  on: boolean
  /** A toggle (default) keeps one name and says `aria-pressed`; else the button is named by what a tap does. */
  toggle?: boolean
  onToggle: () => void
  /** What the star marks (a toggle keeps one name; `aria-pressed` says whether it is on). */
  label: string
  /** The tooltip: what a tap does now. */
  hint?: string
  size?: number
  className?: string
}

/** A star that marks a favourite text or a saved sentence (DECISIONS #154): a 44 px toggle button. */
export function StarButton({ on, toggle = true, onToggle, label, hint, size = 22, className }: StarButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={toggle ? on : undefined}
      aria-label={label}
      title={hint ?? label}
      onClick={onToggle}
      className={cn(
        'grid size-11 shrink-0 place-items-center rounded-full transition-[color,background-color,transform] hover:bg-sunk active:scale-90 active:bg-sunk',
        on ? 'text-gold-ink' : 'text-ink-faint hover:text-ink-soft',
        className,
      )}
    >
      <Icon name="star" size={size} tone={on ? 'gilded' : 'none'} fillOpacity={on ? 1 : undefined} />
    </button>
  )
}
