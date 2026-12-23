import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { unpackText, type BackupSummary } from '@/domain/backup'
import { useRestore } from './useRestore'

/** Restoring from a file. */
export function RestoreCard({ device }: { device?: BackupSummary }) {
  const { t } = useTranslation()
  const fileInput = useRef<HTMLInputElement>(null)
  const { choose, dialogs } = useRestore(device)
  return (
    <>
      <p className="text-sm text-ink-soft">{t('data.restoreHint')}</p>
      <Button variant="secondary" icon="upload-simple" onClick={() => fileInput.current?.click()}>
        {t('data.choose')}
      </Button>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json,application/gzip,.gz"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          // An unreadable file is reported like one that is no backup.
          if (file) void file.arrayBuffer().then((bytes) => unpackText(new Uint8Array(bytes))).then(choose, () => choose(''))
          event.target.value = ''
        }}
      />
      {dialogs}
    </>
  )
}
