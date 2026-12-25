import { describe, expect, it } from 'vitest'
import { needsProtection, protection, type ProtectionInput } from './protection'

const DAY = 86_400_000
const now = 100 * DAY
const ago = (days: number) => now - days * DAY
const state = (input: Partial<ProtectionInput>) => protection({ now, mode: 'folder', inApp: false, hasData: true, changed: true, ...input })

describe('protection (DECISIONS #177)', () => {
  it('says nothing before there is anything to protect', () => {
    expect(state({ hasData: false, changed: false })).toBe('nothing')
    expect(needsProtection(state({ hasData: false }))).toBe(false)
  })

  it('asks for the copies that make themselves where the browser can write files', () => {
    expect(state({ mode: 'folder' })).toBe('setup')
    expect(state({ mode: 'downloads' })).toBe('setup')
    expect(needsProtection('setup')).toBe(true)
  })

  it('goes quiet once they are on, for good', () => {
    expect(state({ device: { lastBackupAt: ago(40) } })).toBe('auto')
    expect(state({ mode: 'downloads', device: {} })).toBe('auto')
    expect(state({ cloud: true })).toBe('auto')
    expect(needsProtection('auto')).toBe(false)
  })

  it('on an iPhone a fresh copy is the protection; it comes back a week later, and only with something new', () => {
    expect(state({ mode: 'manual' })).toBe('manual')
    expect(state({ mode: 'manual', lastBackupAt: ago(6) })).toBe('fresh')
    expect(state({ mode: 'manual', lastBackupAt: ago(7) })).toBe('manual')
    expect(state({ mode: 'manual', lastBackupAt: ago(30), changed: false })).toBe('fresh')
  })

  it('a recent file hides the ribbon where copies could make themselves, too', () => {
    expect(state({ lastBackupAt: ago(2) })).toBe('fresh')
    expect(state({ lastBackupAt: ago(9) })).toBe('setup')
  })

  it('a browser inside another app leads out of it', () => {
    expect(state({ mode: 'manual', inApp: true })).toBe('inApp')
    expect(state({ mode: 'manual', inApp: true, lastBackupAt: ago(1) })).toBe('fresh')
  })

  it('stopped copies speak up only with unsaved work and a day after the last good copy', () => {
    expect(state({ device: { problem: 'permission', lastBackupAt: ago(2) } })).toBe('stopped')
    expect(state({ device: { problem: 'permission', lastBackupAt: ago(0.5) } })).toBe('auto')
    expect(state({ device: { problem: 'permission', lastBackupAt: ago(5) }, changed: false })).toBe('auto')
    expect(state({ device: { problem: 'missing' }, lastBackupAt: ago(3) })).toBe('stopped')
    expect(needsProtection('stopped')).toBe(true)
  })
})
