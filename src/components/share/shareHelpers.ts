import type { TextItem } from '@/db/types'
import { encodeOwnPrayer, MAX_PRAYER_CODE, sharedPrayerHash } from '@/domain/share/prayerLink'
import type { SplitMode } from '@/domain/types'
import { ownPrayerOf } from '@/services/texts'

/** A text can be shared if it is a library prayer or one's own (a Bible reading is reached through the Bible screen). */
export const isShareable = (text: Pick<TextItem, 'source'>) => text.source === 'builtin' || text.source === 'user'

/** This build's own address (so a link works in any deployment, and in tests), with an optional `#…` part. */
export function appAddress(hash = '', origin = window.location.origin): string {
  return new URL(`${import.meta.env.BASE_URL}${hash}`, origin).href
}

/**
 * The link that opens a text in anyone's Teleo (DECISIONS #149): a library prayer by its key, an own prayer with its
 * words inside. `null` for a Bible reading (made when started) or an own prayer too long for a link.
 */
export async function prayerLink(text: TextItem): Promise<string | null> {
  if (text.source === 'builtin' && text.builtinKey) return appAddress(sharedPrayerHash({ kind: 'builtin', key: text.builtinKey }))
  if (text.source !== 'user') return null
  const prayer = await ownPrayerOf(text.id)
  if (!prayer) return null
  const code = await encodeOwnPrayer(prayer)
  return code.length <= MAX_PRAYER_CODE ? appAddress(sharedPrayerHash({ kind: 'own', code })) : null
}

/** The prayer's words as a message: the title, the sentences as written, an invitation and the address. */
export function prayerWords({ title, sentences, splitMode, footer, url }: { title: string; sentences: readonly string[]; splitMode: SplitMode; footer: string; url: string }): string {
  return [title, '', sentences.join(splitMode === 'line' ? '\n' : ' '), '', footer, url].join('\n')
}

export interface DirectLink {
  id: 'whatsapp' | 'telegram' | 'facebook' | 'x' | 'email'
  url: string
}

/** Where to send a link without a system share sheet (desktop browsers, Firefox). */
export function directLinks({ text, url, subject }: { text: string; url: string; subject: string }): DirectLink[] {
  const enc = encodeURIComponent
  return [
    { id: 'whatsapp', url: `https://wa.me/?text=${enc(`${text}\n${url}`)}` },
    { id: 'telegram', url: `https://t.me/share/url?url=${enc(url)}&text=${enc(text)}` },
    { id: 'facebook', url: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}` },
    { id: 'x', url: `https://twitter.com/intent/tweet?text=${enc(text)}&url=${enc(url)}` },
    { id: 'email', url: `mailto:?subject=${enc(subject)}&body=${enc(`${text}\n\n${url}`)}` },
  ]
}

/** A file name from a title: lowercase ASCII words joined by hyphens ("Ojcze nasz" → "ojcze-nasz"). */
export function fileSlug(title: string): string {
  const slug = title
    .toLowerCase()
    .replaceAll('ł', 'l')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/, '')
  return slug || 'teleo'
}
