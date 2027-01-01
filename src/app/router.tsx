import type { ComponentType } from 'react'
import { createHashRouter, type RouteObject } from 'react-router'
import { NotFound, RouteError } from './RouteError'
import { Root } from './Root'
import { TabsLayout } from './TabsLayout'
import type { RouteHandle } from './tabs'

/** Route modules are code-split; each screen folder default-exports its component. */
const screen = (load: () => Promise<{ default: ComponentType }>): Pick<RouteObject, 'lazy'> => ({
  lazy: async () => ({ Component: (await load()).default }),
})

/** Editing forms: no tab bar or support window on phones (see TabsLayout). */
const FORM: RouteHandle = { form: true }

export const routes: RouteObject[] = [
  {
    element: <Root />,
    errorElement: <RouteError />,
    // Shown while the first lazy screen loads: the same splash as index.html.
    hydrateFallbackElement: (
      <div className="boot" aria-hidden>
        <span>TELEO</span>
      </div>
    ),
    children: [
      {
        element: <TabsLayout />,
        children: [
          { index: true, ...screen(() => import('@/screens/Today')) },
          { path: 'library', ...screen(() => import('@/screens/Library')) },
          { path: 'library/new', handle: FORM, ...screen(() => import('@/screens/TextEditor')) },
          { path: 'library/sentences', ...screen(() => import('@/screens/SavedSentences')) },
          { path: 'library/:textId', ...screen(() => import('@/screens/TextDetail')) },
          { path: 'library/:textId/edit', handle: FORM, ...screen(() => import('@/screens/TextEditor')) },
          { path: 'sessions', ...screen(() => import('@/screens/Sessions')) },
          { path: 'sessions/new', handle: FORM, ...screen(() => import('@/screens/SessionBuilder')) },
          { path: 'sessions/:templateId/edit', handle: FORM, ...screen(() => import('@/screens/SessionBuilder')) },
          { path: 'tasks', ...screen(() => import('@/screens/Tasks')) },
          { path: 'tasks/new', handle: FORM, ...screen(() => import('@/screens/Tasks/TaskEditor')) },
          { path: 'tasks/:taskId/edit', handle: FORM, ...screen(() => import('@/screens/Tasks/TaskEditor')) },
          { path: 'progress', ...screen(() => import('@/screens/Progress')) },
          { path: 'progress/history', ...screen(() => import('@/screens/Progress/History')) },
          { path: 'bible', ...screen(() => import('@/screens/Bible')) },
          { path: 'bible/:translation/:book', ...screen(() => import('@/screens/Bible/Book')) },
          { path: 'course', ...screen(() => import('@/screens/Course')) },
          { path: 'course/:lessonId', ...screen(() => import('@/screens/Course/Lesson')) },
          { path: 'novenas', ...screen(() => import('@/screens/Novenas')) },
          { path: 'novenas/:novenaId', ...screen(() => import('@/screens/Novenas/Novena')) },
          { path: 'experiments', ...screen(() => import('@/screens/Experiments')) },
          { path: 'experiments/new', handle: FORM, ...screen(() => import('@/screens/Experiments/New')) },
          { path: 'experiments/:experimentId', ...screen(() => import('@/screens/Experiments/Experiment')) },
          { path: 'dreams', ...screen(() => import('@/screens/Dreams')) },
          { path: 'dreams/new', handle: FORM, ...screen(() => import('@/screens/Dreams/Edit')) },
          { path: 'dreams/:intentionId', ...screen(() => import('@/screens/Dreams/Dream')) },
          { path: 'dreams/:intentionId/edit', handle: FORM, ...screen(() => import('@/screens/Dreams/Edit')) },
          { path: 'settings', ...screen(() => import('@/screens/Settings')) },
          { path: 'settings/mic-test', ...screen(() => import('@/screens/MicTest')) },
          { path: 'settings/data', ...screen(() => import('@/screens/Data')) },
        ],
      },
      { path: 'play/:runId', ...screen(() => import('@/screens/SessionPlayer')) },
      { path: 'play/:runId/summary', ...screen(() => import('@/screens/SessionSummary')) },
      { path: 'onboarding', ...screen(() => import('@/screens/Onboarding')) },
      { path: 'restore', ...screen(() => import('@/screens/Restore')) },
      { path: 'friend', ...screen(() => import('@/screens/Friend')) },
      { path: 'p', ...screen(() => import('@/screens/SharedPrayer')) },
      { path: '*', element: <NotFound /> },
    ],
  },
]

export const createAppRouter = () => createHashRouter(routes)
