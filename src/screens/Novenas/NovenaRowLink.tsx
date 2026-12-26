import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon, type IconName } from '@/components/icons/Icon'
import { IconHalo } from '@/components/ui/IconHalo'
import { ProgressBar } from '@/components/ui/Progress'
import type { NovenaEntry } from '@/domain/novena/types'

interface NovenaRowLinkProps {
  entry: Pick<NovenaEntry, 'id' | 'title' | 'days'>
  detail?: ReactNode
  icon?: IconName
  progress?: { done: number; label: string }
}

/** A novena as a card that opens it: in progress, starting soon or in the list. */
export function NovenaRowLink({ entry, detail, icon = 'church', progress }: NovenaRowLinkProps) {
  return (
    <Link to={`/novenas/${entry.id}`} className="card card-lift flex min-h-14 items-center gap-4 p-4">
      <IconHalo icon={icon} size={44} iconSize={22} />
      <span className="min-w-0 flex-1">
        <span className="block font-serif text-lg leading-snug font-semibold">{entry.title}</span>
        {detail && <span className="line-clamp-2 text-sm text-ink-soft">{detail}</span>}
        {progress && <ProgressBar className="mt-2 h-1.5" tone="gold" value={progress.done} max={entry.days} label={progress.label} />}
      </span>
      <Icon name="caret-right" size={20} className="shrink-0 text-ink-faint" />
    </Link>
  )
}
