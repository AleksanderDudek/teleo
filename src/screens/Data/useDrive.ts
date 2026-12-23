import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DriveError, loadSignIn, signedIn, signIn } from '@/lib/googleDrive'
import { toast } from '@/stores/ui'

/**
 * Work on the user's Drive behind one tap (DECISIONS #172). With `prepare` the sign-in script is loaded beforehand, so the
 * tap itself can open Google's window; `run` signs in when needed, does the work and says what went wrong.
 */
export function useDrive(prepare: boolean) {
  const { t } = useTranslation()
  const [loaded, setLoaded] = useState(false)
  const [offline, setOffline] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!prepare) return
    let current = true
    loadSignIn().then(
      () => current && setLoaded(true),
      () => current && setOffline(true),
    )
    return () => {
      current = false
    }
  }, [prepare])

  const report = (error: unknown) => {
    const code = error instanceof DriveError ? error.code : 'failed'
    if (code === 'failed') console.error('[teleo] Google Drive', error)
    toast({ kind: code === 'cancelled' ? 'info' : 'error', title: t(`data.cloud.errors.${code}`) })
  }

  /** True when the work was done. While Google's window is open the button stays usable: a lost window can be opened again. */
  const run = async (work: () => Promise<void>, email?: string): Promise<boolean> => {
    try {
      if (!signedIn()) await signIn(email)
      setBusy(true)
      await work()
      return true
    } catch (error) {
      report(error)
      return false
    } finally {
      setBusy(false)
    }
  }

  return { loaded, offline, busy, run }
}
