import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { download } from '@/lib/download'
import { canShareFile, prefersShare, shareFile } from '@/lib/saveFile'
import { markBackupDone, prepareBackup } from '@/services/backup'
import { toast } from '@/stores/ui'

/**
 * A backup in one tap from Today, where nothing can be saved by itself (iPhone, DECISIONS #174). The file is made while
 * the reminder is being read: iOS opens the share sheet only straight from a tap.
 */
export function QuickBackup() {
  const { t } = useTranslation()
  const [file, setFile] = useState<File | null>(null)
  useEffect(() => {
    let current = true
    const timer = window.setTimeout(() => {
      prepareBackup().then(
        ({ blob, fileName }) => current && setFile(new File([blob], fileName, { type: 'application/json' })),
        (error: unknown) => console.error('[teleo] creating a backup failed', error),
      )
    }, 800)
    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [])

  const save = async () => {
    if (!file) return
    if (prefersShare() && canShareFile(file)) {
      const result = await shareFile(file, t('data.shareTitle'))
      if (result === 'failed') toast({ kind: 'error', title: t('data.shareFailed') })
      if (result !== 'shared') return
    } else download(file, file.name)
    await markBackupDone()
    toast({ kind: 'success', title: t('data.saved') })
  }

  return (
    <Button size="sm" variant="secondary" icon="download-simple" disabled={!file} onClick={() => void save()}>
      {t(prefersShare() ? 'today.backup.saveToFiles' : 'data.download')}
    </Button>
  )
}
