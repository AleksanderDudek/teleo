/*
 * A link opened before onboarding (a shared prayer, a friend's card) is not lost: its screen is remembered for this
 * tab and opened when onboarding ends (DECISIONS #149). Only those screens, never an address from elsewhere.
 */

type SmallStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const KEY = 'teleo.returnTo'
const LINK_SCREEN = /^\/(p|friend)\?[A-Za-z0-9=&._~%-]+$/

const tabStorage = (): SmallStorage | null => {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage
  } catch {
    return null // storage blocked (private mode in some browsers)
  }
}

export function rememberReturn(path: string, storage: SmallStorage | null = tabStorage()): void {
  if (!storage) return
  if (LINK_SCREEN.test(path)) storage.setItem(KEY, path)
  else storage.removeItem(KEY)
}

/** The remembered screen, once; `null` when there is none. */
export function takeReturn(storage: SmallStorage | null = tabStorage()): string | null {
  if (!storage) return null
  const path = storage.getItem(KEY)
  storage.removeItem(KEY)
  return path && LINK_SCREEN.test(path) ? path : null
}
