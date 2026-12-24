import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearBrowserCopies } from '@/db/copies'
import { db } from '@/db/schema'
import { decryptBackup, readBackupText, unpackText } from '@/domain/backup'
import { FolderError } from '@/lib/backupFolder'
import { resetDb } from '@/test/db'
import { importBackupJson, wipeAllData } from './backup'
import { autoCopyInBrowser, listBrowserCopies, readBrowserCopy } from './browserCopies'
import { autoBackUpToDevice, backUpToDevice, disableDeviceBackup, enableDeviceBackup, readDeviceBackup, replaceDeviceFolder } from './deviceBackup'
import { readSettings } from './settings'
import { createText } from './texts'

const DAY = 86_400_000
const start = new Date(2026, 11, 1, 12).getTime()

const disk = vi.hoisted(() => ({ files: new Map<string, { text: string; at: number }>(), allowed: true, missing: false, clock: 0 }))
const downloads = vi.hoisted(() => [] as { blob: Blob; name: string }[])
/** Runs once, right before or right after the next read of all data. */
const meanwhile = vi.hoisted((): Partial<Record<'before' | 'after', () => Promise<void>>> => ({}))
vi.mock('./backup', async (original) => {
  const actual = await original<typeof import('./backup')>()
  const once = async (moment: 'before' | 'after') => {
    const work = meanwhile[moment]
    delete meanwhile[moment]
    await work?.()
  }
  return {
    ...actual,
    exportBackup: async (now?: number) => {
      await once('before')
      const file = await actual.exportBackup(now)
      await once('after')
      return file
    },
  }
})
vi.mock('@/lib/download', () => ({ download: (blob: Blob, name: string) => downloads.push({ blob, name }) }))
vi.mock('@/lib/backupFolder', async (original) => {
  const { FolderError } = await original<typeof import('@/lib/backupFolder')>()
  const there = () => {
    if (disk.missing) throw new FolderError('missing')
  }
  return {
    FolderError,
    mayWrite: async (_: unknown, { ask = false } = {}) => (disk.allowed ||= ask),
    listFolder: async () => (there(), [...disk.files].map(([id, { text, at }]) => ({ id, createdAt: at, size: text.length })).toSorted((a, b) => b.createdAt - a.createdAt)),
    writeToFolder: async (_: unknown, name: string, text: string) => (there(), disk.files.set(name, { text, at: disk.clock })),
    removeFromFolder: async (_: unknown, name: string) => disk.files.delete(name),
  }
})

const folder = { name: 'Kopie' } as FileSystemDirectoryHandle
const write = async (title: string, at: number) => {
  const id = await createText({ title, type: 'prayer', lang: 'pl', splitMode: 'line', segments: ['Panie, dziękuję Ci za dziś.'] })
  await db.texts.filter((text) => text.title === title).modify({ updatedAt: at })
  return id
}
const auto = (at: number) => ((disk.clock = at), autoBackUpToDevice(at))

beforeEach(async () => {
  await resetDb()
  await clearBrowserCopies()
  Object.assign(disk, { allowed: true, missing: false, clock: start })
  disk.files.clear()
  downloads.length = 0
  await db.texts.clear()
  await write('Pierwsza', start - DAY)
})

describe('copies in a folder on the device (DECISIONS #174)', () => {
  it('writes one file a day, only when something changed, and says when the last one was', async () => {
    await enableDeviceBackup({ folder }, { now: start })
    expect([...disk.files.keys()]).toEqual(['teleo-backup-2026-12-01.json'])
    expect((await readSettings()).meta.lastBackupAt).toBe(start)
    expect(await auto(start + 60_000)).toBe(false)
    expect(await auto(start + 3_600_000)).toBe(false)
    await write('Druga', start + 3_600_000)
    expect(await auto(start + 7_200_000)).toBe(true)
    expect(disk.files.size).toBe(1)
    expect(disk.files.get('teleo-backup-2026-12-01.json')!.text).toContain('Druga')
  })

  it('clears away its own old files and never anyone else’s', async () => {
    disk.files.set('teleo-backup-2025-01-01.json', { text: 'old', at: start - 300 * DAY })
    disk.files.set('teleo-backup-2026-12-01.json', { text: 'someone else', at: start - 1000 })
    await enableDeviceBackup({ folder }, { now: start })
    for (let n = 1; n <= 9; n++) {
      await write(`Dzień ${n}`, start + n * DAY - 1000)
      expect(await auto(start + n * DAY)).toBe(true)
    }
    expect(disk.files.get('teleo-backup-2026-12-01.json')!.text).toBe('someone else')
    expect([...disk.files.keys()].toSorted()).toEqual([
      'teleo-backup-2025-01-01.json',
      'teleo-backup-2026-12-01.json',
      'teleo-backup-2026-12-07.json',
      'teleo-backup-2026-12-08.json',
      'teleo-backup-2026-12-09.json',
      'teleo-backup-2026-12-10.json',
    ])
    expect((await readDeviceBackup())!.files).toHaveLength(4)
  })

  it('remembers what stopped it, and a tap puts it right', async () => {
    await enableDeviceBackup({ folder }, { now: start })
    await write('Druga', start + DAY - 1)
    disk.allowed = false
    expect(await auto(start + DAY)).toBe(false)
    expect((await readDeviceBackup())?.problem).toBe('permission')
    await backUpToDevice(start + DAY)
    expect((await readDeviceBackup())?.problem).toBeUndefined()

    await write('Trzecia', start + 2 * DAY - 1)
    disk.missing = true
    expect(await auto(start + 2 * DAY)).toBe(false)
    expect((await readDeviceBackup())?.problem).toBe('missing')
  })

  it('moves to another folder with the same password, and forgets the files of the old one', async () => {
    await enableDeviceBackup({ folder }, { password: 'hasło-123', iterations: 1000, now: start })
    disk.missing = true
    await write('Druga', start + DAY - 1)
    expect(await auto(start + DAY)).toBe(false)
    expect((await readDeviceBackup())?.problem).toBe('missing')
    disk.missing = false
    disk.files.clear()
    const other = { name: 'Inny' } as FileSystemDirectoryHandle
    await replaceDeviceFolder(other, start + DAY)
    const row = (await readDeviceBackup())!
    expect(row.folder).toEqual(other)
    expect(row.problem).toBeUndefined()
    expect(row.backupKey).toBeDefined()
    expect(row.files).toEqual(['teleo-backup-2026-12-02-protected.json'])
  })

  it('cannot move copies that are switched off', async () => {
    await expect(replaceDeviceFolder(folder)).rejects.toBeInstanceOf(FolderError)
  })

  it('keeps today’s fuller file when the data went back to less', async () => {
    await write('Druga', start - 1)
    await enableDeviceBackup({ folder }, { now: start })
    await db.texts.filter((text) => text.title === 'Druga').delete()
    await db.texts.toCollection().modify({ updatedAt: start + 1 })
    expect(await auto(start + 3_600_000)).toBe(true)
    expect(disk.files.get('teleo-backup-2026-12-01.json')!.text).toContain('Druga')
    expect(disk.files.get('teleo-backup-2026-12-01-2.json')!.text).not.toContain('Druga')
  })

  it.each(['before', 'after'] as const)('keeps the good file when everything is deleted just %s the data is read', async (moment) => {
    await enableDeviceBackup({ folder }, { now: start })
    await write('Druga', start + 1)
    meanwhile[moment] = wipeAllData
    await auto(start + 3_600_000)
    expect(await readDeviceBackup()).toBeUndefined()
    expect(disk.files.get('teleo-backup-2026-12-01.json')!.text).toContain('Pierwsza')
  })

  it('is not switched on when the first file cannot be written', async () => {
    disk.missing = true
    await expect(enableDeviceBackup({ folder })).rejects.toBeInstanceOf(FolderError)
    expect(await readDeviceBackup()).toBeUndefined()
  })

  it('seals the files with a password', async () => {
    await enableDeviceBackup({ folder }, { password: 'hasło-123', iterations: 1000, now: start })
    const { text } = disk.files.get('teleo-backup-2026-12-01-protected.json')!
    expect(text).not.toContain('Pierwsza')
    const read = readBackupText(text)
    expect(read.kind === 'encrypted' && (await decryptBackup(read.envelope, 'hasło-123'))).toContain('Pierwsza')
  })

  it('leaves the files behind when everything on the device is deleted, and they bring it back', async () => {
    await enableDeviceBackup({ folder }, { now: start })
    await wipeAllData()
    expect(await readDeviceBackup()).toBeUndefined()
    expect(await importBackupJson(disk.files.get('teleo-backup-2026-12-01.json')!.text)).toEqual({ ok: true })
    expect(await db.texts.toCollection().first()).toMatchObject({ title: 'Pierwsza' })
  })
})

it('downloads a packed copy once a week', async () => {
  await enableDeviceBackup('downloads', { now: start })
  await write('Druga', start + 1)
  expect(await auto(start + 6 * DAY)).toBe(false)
  expect(await auto(start + 7 * DAY)).toBe(true)
  expect(downloads.map(({ name }) => name)).toEqual(['teleo-backup-2026-12-01.json.gz', 'teleo-backup-2026-12-08.json.gz'])
  expect(await unpackText(new Uint8Array(await downloads[1]!.blob.arrayBuffer()))).toContain('Druga')
  await disableDeviceBackup()
  expect(await auto(start + 30 * DAY)).toBe(false)
})

describe('copies inside the browser (DECISIONS #173)', () => {
  it('keeps the last days, one copy each, and restores one', async () => {
    expect(await autoCopyInBrowser(start)).toBe(true)
    expect(await autoCopyInBrowser(start + 2 * 3_600_000)).toBe(false)
    await write('Druga', start + 3_600_000)
    expect(await autoCopyInBrowser(start + 2 * 3_600_000)).toBe(true)
    expect(await listBrowserCopies()).toHaveLength(1)
    for (let n = 1; n <= 6; n++) {
      await write(`Dzień ${n}`, start + n * DAY - 1)
      await autoCopyInBrowser(start + n * DAY)
    }
    const copies = await listBrowserCopies()
    expect(copies.map(({ day }) => day)).toEqual(['2026-12-07', '2026-12-06', '2026-12-05', '2026-12-04'])
    await db.texts.clear()
    expect(await importBackupJson(await readBrowserCopy(copies[0]!.id))).toEqual({ ok: true })
    expect(await db.texts.count()).toBe(8)
  })

  it.each(['before', 'after'] as const)('leaves nothing behind when everything is deleted just %s the data is read', async (moment) => {
    meanwhile[moment] = wipeAllData
    await autoCopyInBrowser(start)
    expect(await listBrowserCopies()).toEqual([])
  })

  it('makes none of an empty device, and goes with "Delete everything"', async () => {
    await autoCopyInBrowser(start)
    await wipeAllData()
    expect(await listBrowserCopies()).toEqual([])
    expect(await autoCopyInBrowser(start + DAY)).toBe(false)
  })
})
