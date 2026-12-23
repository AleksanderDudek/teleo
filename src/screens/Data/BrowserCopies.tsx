import { useLiveQuery } from 'dexie-react-hooks'
import { useTranslation } from 'react-i18next'
import type { BackupSummary } from '@/domain/backup'
import { listBrowserCopies, readBrowserCopy } from '@/services/browserCopies'
import { toast } from '@/stores/ui'
import { CopyList } from './CopyList'
import { useRestore } from './useRestore'

/** The copies Teleo keeps in this browser by itself (DECISIONS #173). */
export function BrowserCopies({ device }: { device?: BackupSummary }) {
  const { t } = useTranslation()
  const copies = useLiveQuery(listBrowserCopies)
  const restore = useRestore(device)
  if (!copies) return null
  return (
    <>
      <CopyList
        copies={copies}
        label={t('data.auto.inBrowserList')}
        empty={t('data.auto.inBrowserNone')}
        onRestore={(copy) =>
          void readBrowserCopy(copy.id).then(restore.choose, (error: unknown) => {
            console.error('[teleo] copy in the browser unreadable', error)
            toast({ kind: 'error', title: t('data.errors.invalidShape') })
          })
        }
      />
      {restore.dialogs}
    </>
  )
}
