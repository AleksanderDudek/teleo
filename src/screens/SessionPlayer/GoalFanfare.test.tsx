import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fanfarePlan } from '@/domain/feedback/fanfare'
import { initI18n } from '@/i18n'
import { playChime, playFanfare } from '@/lib/sound'
import { GoalFanfare } from './GoalFanfare'

vi.mock('@/lib/sound', () => ({ playFanfare: vi.fn<() => void>(), playChime: vi.fn<() => void>() }))

const stop = vi.fn<(fade?: number) => void>()
const flush = () => act(async () => {})

describe('GoalFanfare (DECISIONS #159)', () => {
  beforeAll(async () => {
    await initI18n('en')
  })
  beforeEach(() => {
    vi.useFakeTimers()
    vi.mocked(playFanfare).mockResolvedValue({ seconds: 3, stop })
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  it("shows the goal, the bonus and the day's line, and plays the day's music", async () => {
    render(<GoalFanfare goalDays={2} sounds onClose={() => {}} />)
    await flush()
    expect(screen.getByRole('heading', { name: 'Daily goal reached! Hallelujah!' })).toBeInTheDocument()
    expect(screen.getByText('+50 XP')).toBeInTheDocument()
    expect(screen.getByText('The angel choir just took a deep breath.')).toBeInTheDocument()
    expect(playFanfare).toHaveBeenCalledWith(fanfarePlan(2))
  })

  it('closes on Amen, once, and fades the music out', async () => {
    const onClose = vi.fn<() => void>()
    render(<GoalFanfare goalDays={1} sounds onClose={onClose} />)
    await flush()
    fireEvent.click(screen.getByRole('button', { name: 'Amen, onwards' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(stop).toHaveBeenCalled()
  })

  it('closes on Escape', async () => {
    const onClose = vi.fn<() => void>()
    render(<GoalFanfare goalDays={1} sounds onClose={onClose} />)
    await flush()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes by itself a second after the music ends', async () => {
    const onClose = vi.fn<() => void>()
    render(<GoalFanfare goalDays={1} sounds onClose={onClose} />)
    await flush()
    act(() => vi.advanceTimersByTime(3999))
    expect(onClose).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('without sound plays nothing and closes after the quiet pause', async () => {
    const onClose = vi.fn<() => void>()
    render(<GoalFanfare goalDays={1} sounds={false} onClose={onClose} />)
    await flush()
    expect(playFanfare).not.toHaveBeenCalled()
    expect(playChime).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(5000))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('rings the goal chime when the music cannot play', async () => {
    vi.mocked(playFanfare).mockResolvedValue(null)
    render(<GoalFanfare goalDays={1} sounds onClose={() => {}} />)
    await flush()
    expect(playChime).toHaveBeenCalledWith('goal')
  })
})
