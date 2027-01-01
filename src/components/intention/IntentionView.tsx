import { useIntention } from '@/hooks/useIntentions'
import { intentionText } from '@/domain/intention/rules'
import { cn } from '@/lib/cn'
import { PhotoStrip } from './PhotoStrip'

/**
 * The words and photographs of an intention under its name (DECISIONS #189): line breaks as written, as long as it is —
 * the page or the player's sentence area scrolls. `brief` shows the first lines only (an experiment's page, where the
 * day's prayer must stay in reach). Nothing when the intention has only a name.
 */
export function IntentionView({ intentionId, brief, className }: { intentionId: string | undefined; brief?: boolean; className?: string }) {
  const found = useIntention(intentionId)
  if (!found) return null
  const text = intentionText(found.intention)
  if (!text && found.photos.length === 0) return null
  return (
    <div data-testid="intention-view" className={cn('w-full space-y-4 text-left', className)}>
      {text && <p className={cn('font-serif text-lg leading-relaxed break-words whitespace-pre-wrap', brief && 'line-clamp-4')}>{text}</p>}
      <PhotoStrip photos={found.photos} />
    </div>
  )
}
