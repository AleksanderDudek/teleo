import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { protectionChanged } from '@/hooks/useProtection'
import { download } from '@/lib/download'
import { canShareFile, prefersShare, shareFile } from '@/lib/saveFile'
import { markBackupDone, prepareBackup } from '@/services/backup'
import { toast } from '@/stores/ui'

/**
 * A backup in one tap where nothing can be saved by itself (iPhone, DECISIONS #174, #177). The file is made while the
 * words around the button are being read: iOS opens the share sheet only straight from a tap.
 */
export function QuickBackup({ lit = false, onSaved }: { lit?: boolean; onSaved?: () => void }) {
  const { t } = useTranslation()
  // When the file was read: work done after it is not in it, so it is not counted as saved.
  const [file, setFile] = useState<{ file: File; madeAt: number } | null>(null)
  useEffect(() => {
    let current = true
    const timer = window.setTimeout(() => {
      const madeAt = Date.now()
      prepareBackup({ now: madeAt }).then(
        ({ blob, fileName }) => current && setFile({ file: new File([blob], fileName, { type: 'application/json' }), madeAt }),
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
    if (prefersShare() && canShareFile(file.file)) {
      const result = await shareFile(file.file, t('data.shareTitle'))
      if (result === 'failed') toast({ kind: 'error', title: t('data.shareFailed') })
      if (result !== 'shared') return
    } else download(file.file, file.file.name)
    await markBackupDone(file.madeAt)
    toast({ kind: 'success', title: t('data.saved') })
    protectionChanged()
    onSaved?.()
  }

  return (
    <Button variant={lit ? 'primary' : 'secondary'} icon="download-simple" disabled={!file} onClick={() => void save()}>
      {t(prefersShare() ? 'today.backup.saveToFiles' : 'data.download')}
    </Button>
  )
}
