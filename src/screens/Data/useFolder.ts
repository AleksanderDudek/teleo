import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FolderError } from '@/lib/backupFolder'
import { toast } from '@/stores/ui'

/** Work on the device's files behind a tap; says what went wrong. `run` is true when the work was done. */
export function useFolder() {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const run = async (work: () => Promise<void>): Promise<boolean> => {
    setBusy(true)
    try {
      await work()
      return true
    } catch (error) {
      const code = error instanceof FolderError ? error.code : 'failed'
      if (code !== 'permission') console.error('[teleo] backup folder', error)
      toast({ kind: 'error', title: t(`data.auto.errors.${code}`) })
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, run }
}
