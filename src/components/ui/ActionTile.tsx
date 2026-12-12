import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import { Icon, type IconName } from '@/components/icons/Icon'
import { cn } from '@/lib/cn'

/*
 * Secondary actions under one wide primary button (DECISIONS #161): equal tiles, icon over a short label, so they read
 * as one group of alike choices and none competes with the primary. At least 64 px tall for a thumb.
 */
const TILE =
  'flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border border-line bg-surface px-1.5 py-2 text-center text-[0.8rem] leading-tight font-semibold text-ink transition-[background-color,transform] duration-200 hover:bg-sunk active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45'

export function ActionTile({ icon, label, className, type = 'button', ...rest }: { icon: IconName; label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={cn(TILE, className)} {...rest}>
      <Icon name={icon} size={22} />
      <span className="line-clamp-2">{label}</span>
    </button>
  )
}

export function ActionTileLink({ icon, label, className, ...rest }: { icon: IconName; label: string } & LinkProps) {
  return (
    <Link className={cn(TILE, className)} {...rest}>
      <Icon name={icon} size={22} />
      <span className="line-clamp-2">{label}</span>
    </Link>
  )
}

/** A row of tiles, as many columns as tiles. */
export function ActionTiles({ count, className, children }: { count: number; className?: string; children: ReactNode }) {
  return (
    <div className={cn('grid gap-2', className)} style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
      {children}
    </div>
  )
}
