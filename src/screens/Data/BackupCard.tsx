import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/icons/Icon'
import { Button } from '@/components/ui/Button'
import { Switch } from '@/components/ui/Switch'
import { download } from '@/lib/download'
import { canShareFile, prefersShare, shareFile } from '@/lib/saveFile'
import { protectionChanged } from '@/hooks/useProtection'
import { markBackupDone, prepareBackup } from '@/services/backup'
import { toast } from '@/stores/ui'
import { formatBytes } from './format'
import { NewPassword } from './NewPassword'
import { passwordReady } from './password'

interface Prepared {
  file: File
  size: number
  encrypted: boolean
  /** When the data was read: what is done after it is not in the file (DECISIONS #177). */
  madeAt: number
}

/**
 * Making a backup in two taps (DECISIONS #110): "Create" builds the file (reading everything and, with a
 * password, encrypting takes a moment); then saving or sharing it is a fresh tap, which iOS requires for the
 * share sheet. `lit`: the file is this screen's one action (an iPhone with a copy due, DECISIONS #179).
 */
export function BackupCard({ lastBackupAt, lit = false }: { lastBackupAt?: number; lit?: boolean }) {
  const { t, i18n } = useTranslation()
  const [protect, setProtect] = useState(false)
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [preparing, setPreparing] = useState(false)
  const [prepared, setPrepared] = useState<Prepared | null>(null)
  const date = (ms: number) => new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(ms)

  const ready = !protect || passwordReady(password, repeat)

  // A file made with other options is stale: make it again. (The options are locked while a file is being made.)
  const changed = <T,>(set: (value: T) => void) => (value: T) => {
    set(value)
    setPrepared(null)
  }

  const create = async () => {
    setPreparing(true)
    try {
      const madeAt = Date.now()
      const backup = await prepareBackup({ password: protect ? password : undefined, now: madeAt })
      setPrepared({ file: new File([backup.blob], backup.fileName, { type: 'application/json' }), size: backup.size, encrypted: backup.encrypted, madeAt })
    } catch (error) {
      console.error('[teleo] creating a backup failed', error)
      toast({ kind: 'error', title: t('data.createFailed') })
    } finally {
      setPreparing(false)
    }
  }

  const done = async (madeAt: number) => {
    await markBackupDone(madeAt)
    toast({ kind: 'success', title: t('data.saved') })
    protectionChanged()
  }

  const save = () => {
    if (!prepared) return
    download(prepared.file, prepared.file.name)
    void done(prepared.madeAt)
  }

  const share = async () => {
    if (!prepared) return
    const result = await shareFile(prepared.file, t('data.shareTitle'))
    if (result === 'shared') void done(prepared.madeAt)
    else if (result === 'failed') toast({ kind: 'error', title: t('data.shareFailed') })
  }

  const shareable = prepared ? canShareFile(prepared.file) : false
  const shareFirst = shareable && prefersShare()
  const shareButton = shareable && (
    <Button key="share" variant={shareFirst ? 'primary' : 'secondary'} icon="cloud-arrow-up" onClick={() => void share()}>
      {t('data.share')}
    </Button>
  )
  const downloadButton = (
    <Button key="download" variant={shareFirst ? 'secondary' : 'primary'} icon="download-simple" onClick={save}>
      {t('data.download')}
    </Button>
  )

  return (
    <>
      <p className="text-sm text-ink-soft">{t('data.backupHint')}</p>
      <p className="text-sm font-medium">{lastBackupAt ? t('data.lastBackup', { date: date(lastBackupAt) }) : t('data.neverBackedUp')}</p>

      <div className="border-t border-line">
        <Switch checked={protect} onChange={changed(setProtect)} label={t('data.protect')} description={t('data.protectHint')} disabled={preparing} />
      </div>
      {protect && (
        <NewPassword
          password={password}
          repeat={repeat}
          disabled={preparing}
          onPassword={changed(setPassword)}
          onRepeat={changed(setRepeat)}
        />
      )}

      {prepared ? (
        <div className="space-y-3 rounded-2xl bg-sunk p-4" aria-live="polite">
          <p className="flex items-center gap-3">
            <Icon name={prepared.encrypted ? 'lock-simple' : 'file-text'} size={28} className="shrink-0 text-gold-ink" />
            <span className="min-w-0">
              <span className="block font-semibold">{t('data.ready')}</span>
              <span className="block truncate text-sm text-ink-soft">
                {prepared.file.name} · {formatBytes(prepared.size, i18n.language)}
                {prepared.encrypted ? ` · ${t('data.protectedFile')}` : ''}
              </span>
            </span>
          </p>
          <div className="flex flex-wrap gap-2">{shareFirst ? [shareButton, downloadButton] : [downloadButton, shareButton]}</div>
          <p className="text-xs text-ink-faint">{shareable ? t('data.whereToKeep') : t('data.whereToKeepDownload')}</p>
        </div>
      ) : (
        <Button variant={lit ? 'primary' : 'secondary'} icon="database" onClick={() => void create()} disabled={!ready || preparing}>
          {preparing ? t('data.preparing') : t('data.create')}
        </Button>
      )}
    </>
  )
}
