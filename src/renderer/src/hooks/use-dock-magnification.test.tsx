// @vitest-environment happy-dom

import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDockMagnification } from './use-dock-magnification'

function DockToolbarHarness({ expanded }: { expanded: boolean }) {
  const ref = useDockMagnification<HTMLDivElement>({
    amplitude: 0.14,
    influenceRadius: 80,
    freezeOnPress: true
  })

  return (
    <div ref={ref} data-testid="dock-toolbar" style={{ display: 'flex', gap: 8 }}>
      <button
        type="button"
        data-dock-magnify-item
        data-testid="popup-trigger"
        aria-haspopup="dialog"
        aria-expanded={expanded}
      >
        Gemini 4 Neon XHigh
      </button>
    </div>
  )
}

describe('useDockMagnification open-popup stability', () => {
  const originalMatchMedia = window.matchMedia
  let rafQueue: FrameRequestCallback[] = []

  beforeEach(() => {
    rafQueue = []
    window.matchMedia = vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    })
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb)
      return rafQueue.length
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
  })

  afterEach(() => {
    window.matchMedia = originalMatchMedia
    vi.restoreAllMocks()
  })

  it('clears magnification immediately when a popup opens and stays at 0px drift while hovered', async () => {
    const { getByTestId, rerender } = render(<DockToolbarHarness expanded={false} />)
    const toolbar = getByTestId('dock-toolbar')
    const trigger = getByTestId('popup-trigger')

    const rect: DOMRect = {
      left: 100,
      right: 240,
      top: 500,
      bottom: 530,
      width: 140,
      height: 30,
      x: 100,
      y: 500,
      toJSON: () => ({})
    }
    toolbar.getBoundingClientRect = () => rect
    trigger.getBoundingClientRect = () => rect
    Object.defineProperty(trigger, 'offsetWidth', { value: 140, configurable: true })
    Object.defineProperty(trigger, 'offsetHeight', { value: 30, configurable: true })

    act(() => {
      toolbar.dispatchEvent(
        new PointerEvent('pointermove', { clientX: 170, clientY: 515, pointerType: 'mouse' })
      )
      for (let i = 0; i < 3 && rafQueue.length > 0; i++) {
        rafQueue.shift()?.(16 * (i + 1))
      }
    })
    expect(trigger.style.getPropertyValue('--dock-scale')).not.toBe('')

    rerender(<DockToolbarHarness expanded={true} />)
    await act(async () => {
      await Promise.resolve()
    })
    expect(trigger.style.getPropertyValue('--dock-scale')).toBe('')
    expect(trigger.style.getPropertyValue('--dock-x')).toBe('')
    expect(trigger.style.getPropertyValue('--dock-lift')).toBe('')

    act(() => {
      toolbar.dispatchEvent(
        new PointerEvent('pointermove', { clientX: 170, clientY: 515, pointerType: 'mouse' })
      )
      for (let i = 0; i < 3 && rafQueue.length > 0; i++) {
        rafQueue.shift()?.(64 + 16 * i)
      }
    })
    expect(trigger.style.getPropertyValue('--dock-scale')).toBe('')
    expect(trigger.style.getPropertyValue('--dock-x')).toBe('')
    expect(trigger.style.getPropertyValue('--dock-lift')).toBe('')
  })
})
