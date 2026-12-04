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
