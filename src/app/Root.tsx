import { Navigate, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { CelebrationHost } from '@/components/celebration/CelebrationHost'
import { Toasts } from '@/components/ui/Toasts'
import { useSettingsStore } from '@/stores/settings'
import { CloudBackupEffects } from './CloudBackupEffects'
import { DeviceBackupEffects } from './DeviceBackupEffects'
import { PwaUpdatePrompt } from './PwaUpdatePrompt'
import { ReminderEffects } from './ReminderEffects'

/** Routes a first-time visitor may open before onboarding (an invitation link must not be lost, a backup may come first). */
const OPEN_BEFORE_ONBOARDING = new Set(['/onboarding', '/friend', '/p', '/restore'])

/** Top-level route element: onboarding gate, toasts, achievement pop-ups, update prompt, scroll restoration. */
export function Root() {
  const onboarded = useSettingsStore((s) => s.app.onboardingCompleted)
  const { pathname } = useLocation()

  if (!onboarded && !OPEN_BEFORE_ONBOARDING.has(pathname)) return <Navigate to="/onboarding" replace />

  return (
    <>
      <Outlet />
      <Toasts />
      <CelebrationHost />
      <PwaUpdatePrompt />
      <ReminderEffects />
      <CloudBackupEffects />
      <DeviceBackupEffects />
      <ScrollRestoration />
    </>
  )
}
