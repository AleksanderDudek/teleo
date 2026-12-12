import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SearchField } from './SearchField'

describe('SearchField (DECISIONS #145)', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  const setup = (value = '') => {
    const onChange = vi.fn<(value: string) => void>()
    const view = render(<SearchField value={value} onChange={onChange} label="Search" debounceMs={250} />)
    return { onChange, input: screen.getByRole('searchbox', { name: 'Search' }), view }
  }

  it('hands on what is typed once the typing stops, not on every key', () => {
    const { onChange, input } = setup()
    fireEvent.change(input, { target: { value: 'sp' } })
    act(() => vi.advanceTimersByTime(100))
    fireEvent.change(input, { target: { value: 'spouse' } })
    act(() => vi.advanceTimersByTime(200))
    expect(onChange).not.toHaveBeenCalled()
    expect(input).toHaveProperty('value', 'spouse')
    act(() => vi.advanceTimersByTime(60))
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith('spouse')
  })

  it('hands it on at once on Enter, and an emptied box at once', () => {
    const { onChange, input } = setup()
    fireEvent.change(input, { target: { value: 'fear' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onChange).toHaveBeenLastCalledWith('fear')
    fireEvent.change(input, { target: { value: '' } })
    act(() => vi.advanceTimersByTime(0))
    expect(onChange).toHaveBeenLastCalledWith('')
    act(() => vi.advanceTimersByTime(500))
    expect(onChange).toHaveBeenCalledTimes(2)
  })

  it('shows a value changed from outside (filters cleared, the way back)', () => {
    const { input, view, onChange } = setup('fear')
    expect(input).toHaveProperty('value', 'fear')
    view.rerender(<SearchField value="" onChange={onChange} label="Search" debounceMs={250} />)
    expect(input).toHaveProperty('value', '')
    act(() => vi.advanceTimersByTime(500))
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('SearchField recent searches (DECISIONS #161)', () => {
  afterEach(cleanup)

  const setup = (items: string[] = ['fear', 'debt']) => {
    const onChange = vi.fn<(value: string) => void>()
    const onCommit = vi.fn<(value: string) => void>()
    const onClear = vi.fn<() => void>()
    render(<SearchField value="" onChange={onChange} onCommit={onCommit} label="Search" recent={{ items, label: 'Recent', clearLabel: 'Clear', onClear }} />)
    return { onChange, onCommit, onClear, input: screen.getByRole('searchbox', { name: 'Search' }) }
  }

  it('offers recent searches only while the empty box has the focus', () => {
    const { input } = setup()
    expect(screen.queryByRole('group', { name: 'Recent' })).toBeNull()
    fireEvent.focus(input)
    expect(screen.getByRole('group', { name: 'Recent' })).toBeTruthy()
    fireEvent.change(input, { target: { value: 'f' } })
    expect(screen.queryByRole('group', { name: 'Recent' })).toBeNull()
  })

  it('hides them a moment after the box is left, so a tap below lands before anything moves', () => {
    vi.useFakeTimers()
    try {
      const { input } = setup()
      fireEvent.focus(input)
      fireEvent.blur(input, { relatedTarget: null })
      expect(screen.getByRole('group', { name: 'Recent' })).toBeTruthy()
      act(() => vi.advanceTimersByTime(300))
      expect(screen.queryByRole('group', { name: 'Recent' })).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('searches a recent one at once and counts it as meant', () => {
    const { input, onChange, onCommit } = setup()
    fireEvent.focus(input)
    fireEvent.click(screen.getByRole('button', { name: 'debt' }))
    expect(onChange).toHaveBeenLastCalledWith('debt')
    expect(onCommit).toHaveBeenLastCalledWith('debt')
    expect(input).toHaveProperty('value', 'debt')
  })

  it('commits on Enter, not for an empty box, and clears on request', () => {
    const { input, onCommit, onClear } = setup()
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: 'sleep' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onCommit).toHaveBeenCalledWith('sleep')
    fireEvent.change(input, { target: { value: '' } })
    fireEvent.focus(input)
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(onClear).toHaveBeenCalled()
  })

  it('keeps the chips through a blur the tap itself causes (Safari does not focus a tapped button)', () => {
    const { input, onChange } = setup()
    fireEvent.focus(input)
    const chip = screen.getByRole('button', { name: 'fear' })
    fireEvent.pointerDown(chip)
    fireEvent.blur(input, { relatedTarget: null })
    fireEvent.click(chip)
    expect(onChange).toHaveBeenLastCalledWith('fear')
    expect(document.activeElement).toBe(input)
  })

  it('shows nothing without recent searches', () => {
    const { input } = setup([])
    fireEvent.focus(input)
    expect(screen.queryByRole('group', { name: 'Recent' })).toBeNull()
  })
})
