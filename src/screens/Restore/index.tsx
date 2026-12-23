import { useLiveQuery } from 'dexie-react-hooks'
import { useTranslation } from 'react-i18next'
import { Card } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { cloudAvailable } from '@/config/google'
import { CloudCard } from '@/screens/Data/CloudCard'
import { RestoreCard } from '@/screens/Data/RestoreCard'
import { canPickFolder } from '@/lib/backupFolder'
import { BrowserCopies } from '@/screens/Data/BrowserCopies'
import { FolderRestore } from '@/screens/Data/FolderRestore'
import { listBrowserCopies } from '@/services/browserCopies'
import { deviceSummary } from '@/services/backup'

/** "I have a backup" on the first screen (DECISIONS #171): bring the data back before setting anything up. */
export default function Restore() {
  const { t } = useTranslation()
  const device = useLiveQuery(deviceSummary)
  const inBrowser = useLiveQuery(async () => (await listBrowserCopies()).length > 0)
  return (
    // No ribbons above this screen: the header's bar sticks right under the status bar.
    <main className="mx-auto min-h-dvh max-w-lg px-5 pt-[env(safe-area-inset-top)] [--chrome-top:env(safe-area-inset-top,0px)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">
      <PageHeader backTo="/onboarding" title={t('restore.title')} subtitle={t('restore.lead')} />
      <div className="space-y-8">
        {inBrowser && (
          <section aria-labelledby="restore-browser">
            <h2 id="restore-browser" className="mb-3 text-2xl font-semibold">
              {t('data.auto.inBrowserTitle')}
            </h2>
            <Card className="space-y-4">
              <BrowserCopies device={device} />
            </Card>
          </section>
        )}
        {canPickFolder() && (
          <section aria-labelledby="restore-folder">
            <h2 id="restore-folder" className="mb-3 text-2xl font-semibold">
              {t('restore.folderTitle')}
            </h2>
            <Card className="space-y-4">
              <FolderRestore device={device} />
            </Card>
          </section>
        )}
        {cloudAvailable && (
          <section aria-labelledby="restore-cloud">
            <h2 id="restore-cloud" className="mb-3 text-2xl font-semibold">
              {t('data.cloud.title')}
            </h2>
            <Card className="space-y-4">
              <CloudCard device={device} restoreOnly />
            </Card>
          </section>
        )}
        <section aria-labelledby="restore-file">
          <h2 id="restore-file" className="mb-3 text-2xl font-semibold">
            {t('restore.fileTitle')}
          </h2>
          <Card className="space-y-4">
            <RestoreCard device={device} />
          </Card>
        </section>
      </div>
    </main>
  )
}
