import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CELEBRATION_STYLE, type Celebration } from '@/domain/feedback/celebration'
import { initI18n } from '@/i18n'
import { playAchievement, playLevelUp } from '@/lib/sound'
import { AchievementCelebration } from './AchievementCelebration'

vi.mock('@/lib/sound', () => ({ playAchievement: vi.fn<() => void>(), playLevelUp: vi.fn<() => void>() }))

const third: Celebration = { kind: 'achievement', key: 'streak.3', ruleId: 'streak.3', tier: 'bronze', xp: 25, next: { ruleId: 'streak.4', value: 3, threshold: 4 } }
const silver: Celebration = { kind: 'achievement', key: 'streak.11', ruleId: 'streak.11', tier: 'silver', xp: 50 }
const level: Celebration = { kind: 'level', key: 'level:4', level: 4 }

describe('AchievementCelebration (DECISIONS #167)', () => {
  beforeAll(async () => {
    await initI18n('en')
  })
  beforeEach(() => {
    vi.useFakeTimers()
    Object.defineProperty(navigator, 'vibrate', { value: vi.fn<() => boolean>(), configurable: true })
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  it('says what was achieved: the medal, its name, tier, what it took, the XP and the next goal', () => {
    render(<AchievementCelebration items={[third]} more={0} sounds onDone={() => {}} />)
    expect(screen.getByRole('dialog', { name: 'On the Third Day' })).toBeInTheDocument()
    expect(screen.getByText('Yes! A new achievement')).toBeInTheDocument()
    expect(screen.getByText('Bronze')).toBeInTheDocument()
    expect(screen.getByText('3 days in a row')).toBeInTheDocument()
    expect(screen.getByText('In Scripture the third day is the day things turn. This one counts too.')).toBeInTheDocument()
    expect(screen.getByText('+25 XP')).toBeInTheDocument()
    expect(screen.getByText('Next goal')).toBeInTheDocument()
    expect(screen.getByText('Lazarus, Come Out!')).toBeInTheDocument()
    expect(screen.getByText('3 of 4')).toBeInTheDocument()
    expect(playAchievement).toHaveBeenCalledWith('bronze')
    expect(navigator.vibrate).toHaveBeenCalledWith([...CELEBRATION_STYLE.bronze.vibrate])
  })

  it('goes from one pop-up to the next, and the last one closes once', () => {
    const onDone = vi.fn<() => void>()
    render(<AchievementCelebration items={[third, silver]} more={0} sounds onDone={onDone} />)
    expect(screen.getByText('1 of 2')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    // The button's tap does not also count as a tap on the backdrop: the second pop-up stays.
    expect(screen.getByText('2 of 2')).toBeInTheDocument()
    expect(playAchievement).toHaveBeenLastCalledWith('silver')
    fireEvent.click(screen.getByRole('button', { name: 'Praise God!' }))
    fireEvent.click(screen.getByTestId('achievement-celebration'))
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('moves on by itself, later for a bigger medal', () => {
    const onDone = vi.fn<() => void>()
    render(<AchievementCelebration items={[third, silver]} more={0} sounds onDone={onDone} />)
    act(() => vi.advanceTimersByTime(CELEBRATION_STYLE.bronze.seconds * 1000))
    expect(screen.getByText('2 of 2')).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(CELEBRATION_STYLE.silver.seconds * 1000 - 1))
    expect(onDone).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('a tap anywhere moves on; Escape skips the rest', () => {
    const onDone = vi.fn<() => void>()
    render(<AchievementCelebration items={[third, silver, level]} more={0} sounds onDone={onDone} />)
    fireEvent.click(screen.getByTestId('achievement-celebration'))
    expect(screen.getByText('2 of 3')).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('celebrates a new level with its name, and names what else unlocked on the last pop-up', () => {
    render(<AchievementCelebration items={[level]} more={4} sounds onDone={() => {}} />)
    expect(screen.getByRole('heading', { name: 'Level 4' })).toBeInTheDocument()
    expect(screen.getByText('Shoot')).toBeInTheDocument()
    expect(screen.getByText('And 4 more – all waiting in the gallery.')).toBeInTheDocument()
    expect(playLevelUp).toHaveBeenCalled()
  })

  it('stays silent with the sounds off', () => {
    render(<AchievementCelebration items={[third]} more={0} sounds={false} onDone={() => {}} />)
    expect(playAchievement).not.toHaveBeenCalled()
  })
})
