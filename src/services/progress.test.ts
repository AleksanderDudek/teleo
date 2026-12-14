import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/schema'
import { milestoneTrack, ACHIEVEMENT_RULES, TIER_XP } from '@/domain/gamification'
import { resetDb } from '@/test/db'
import { emptyDailyStats, evaluateGlobalAchievements } from './progress'
import { readSettings, updateAppSettings } from './settings'

const at = (day: number) => new Date(2026, 8, day, 12).getTime()

beforeEach(async () => {
  await resetDb()
  await updateAppSettings({ uiLang: 'pl', dayStartHour: 3 })
})

describe('a veteran meeting the sentence milestones (DECISIONS #165)', () => {
  it('unlocks every rung already passed at once, with its XP, and nothing more on the next look', async () => {
    await db.dailyStats.put({ ...emptyDailyStats('2026-09-01'), segmentsAccepted: 1234, langs: ['pl'] })
    const unlocked = await evaluateGlobalAchievements(at(2))
    const rungs = unlocked.filter((unlock) => ACHIEVEMENT_RULES.find((rule) => rule.id === unlock.ruleId)?.metric === 'totalSegments')
    expect(rungs).toHaveLength(milestoneTrack(ACHIEVEMENT_RULES, 1234).reached)
    expect(rungs.map((unlock) => unlock.ruleId)).toEqual(expect.arrayContaining(['sentences.10', 'total.1000', 'sentences.1200']))

    const xp = unlocked.reduce((sum, unlock) => sum + TIER_XP[unlock.tier], 0)
    expect((await readSettings()).game.totalXp).toBe(xp)
    expect((await db.xpLedger.toArray()).reduce((sum, row) => sum + row.amount, 0)).toBe(xp)
    expect(await db.achievements.count()).toBe(unlocked.length)

    expect(await evaluateGlobalAchievements(at(2))).toEqual([])
  })
})
