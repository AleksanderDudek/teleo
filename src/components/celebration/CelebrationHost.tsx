import { useAppSettings } from '@/stores/settings'
import { clearCelebrations, useCelebrationStore } from '@/stores/celebrations'
import { AchievementCelebration } from './AchievementCelebration'

/** Shows the queued achievement pop-ups over any screen (DECISIONS #167); mounted once, in `Root`. */
export function CelebrationHost() {
  const queue = useCelebrationStore((state) => state.queue)
  const more = useCelebrationStore((state) => state.more)
  const app = useAppSettings()
  const first = queue[0]
  if (!first || !app.celebrations) return null
  // A new batch after the last one closed starts again from its first pop-up.
  return <AchievementCelebration key={first.key} items={queue} more={more} sounds={app.sounds} onDone={clearCelebrations} />
}
