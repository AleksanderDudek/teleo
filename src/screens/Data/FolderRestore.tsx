import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { unpackText, type BackupSummary, type DeviceCopy } from '@/domain/backup'
import { folderPath, listFolder, pickFolder, readFromFolder } from '@/lib/backupFolder'
import { enableDeviceBackup, readDeviceBackup } from '@/services/deviceBackup'
import { CopyList } from './CopyList'
import { useFolder } from './useFolder'
import { useRestore } from './useRestore'

/**
 * The way back from the Teleo folder on a browser that lost its data (DECISIONS #174): open the folder, take a copy.
 * Afterwards the copies go on into the same folder, sealed with the same password if they were.
 */
export function FolderRestore({ device }: { device?: BackupSummary }) {
  const { t } = useTranslation()
  const [found, setFound] = useState<{ folder: FileSystemDirectoryHandle; copies: DeviceCopy[] } | null>(null)
  const { busy, run } = useFolder()
  const restore = useRestore(device, {
    onRestored: async (password) => {
      if (found && !(await readDeviceBackup())) await enableDeviceBackup({ folder: found.folder }, { password })
    },
  })
  const open = () =>
    void run(async () => {
      const folder = await pickFolder()
      if (folder) setFound({ folder, copies: await listFolder(folder) })
    })
  return (
    <>
      <p className="text-sm text-ink-soft">{t('data.auto.restoreHint')}</p>
      <Button variant="secondary" icon="hard-drives" disabled={busy} onClick={open}>
        {t('data.auto.openFolder')}
      </Button>
      {found && (
        <CopyList
          copies={found.copies}
          label={t('data.auto.inFolderList')}
          empty={t('data.auto.folderEmpty', { folder: folderPath(found.folder) })}
          disabled={busy}
          onRestore={(copy) =>
            void run(async () => restore.choose(await unpackText(new Uint8Array(await (await readFromFolder(found.folder, copy.id)).arrayBuffer()))))
          }
        />
      )}
      {restore.dialogs}
    </>
  )
}
