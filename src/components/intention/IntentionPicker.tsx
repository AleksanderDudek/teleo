import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/icons/Icon'
import { Dialog } from '@/components/ui/Dialog'
import type { IntentionRow } from '@/db/types'
import { galleryOrder } from '@/domain/intention/rules'
import { IntentionCard } from './IntentionCard'

/** Choosing an intention of the dream gallery, those still asked for first. */
export function IntentionPicker({ open, intentions, onPick, onClose }: { open: boolean; intentions: readonly IntentionRow[]; onPick: (intention: IntentionRow) => void; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onClose={onClose} title={t('dreams.pickTitle')}>
      <ul className="-mx-2 max-h-[60dvh] space-y-1 overflow-y-auto">
        {galleryOrder(intentions).map((intention) => (
          <li key={intention.id}>
            <button type="button" onClick={() => onPick(intention)} className="block w-full rounded-2xl p-2 hover:bg-sunk">
              <IntentionCard intention={intention} row end={<Icon name="caret-right" size={18} className="shrink-0 text-ink-faint" />} />
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  )
}
