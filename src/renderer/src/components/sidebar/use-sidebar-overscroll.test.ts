// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { attachSidebarOverscroll } from './use-sidebar-overscroll'

function createSidebarFixture(opts: {
  clientHeight: number
  scrollHeight: number
  scrollTop?: number
}) {
  const root = document.createElement('div')
  const list = document.createElement('div')
  list.setAttribute('data-worktree-sidebar', '')
  Object.defineProperty(list, 'clientHeight', { value: opts.clientHeight, configurable: true })
  Object.defineProperty(list, 'scrollHeight', { value: opts.scrollHeight, configurable: true })
  let scrollTop = opts.scrollTop ?? 0
  Object.defineProperty(list, 'scrollTop', {
    get: () => scrollTop,
    set: (v: number) => {
      scrollTop = v
    },
    configurable: true
  })
  const content = document.createElement('div')
  content.setAttribute('data-sidebar-scroll-content', '')
  list.appendChild(content)
  root.appendChild(list)
  document.body.appendChild(root)
  return { root, list, content }
}

function parseTranslateY(el: HTMLElement): number {
  const raw = el.style.translate
  if (!raw) {
    return 0
  }
  const match = raw.match(/0px\s+(-?\d+(?:\.\d+)?)px/)
  return match ? Number(match[1]) : Number.NaN
}

function dispatchWheel(target: HTMLElement, deltaY: number, deltaX = 0): void {
  target.dispatchEvent(
    new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      deltaMode: WheelEvent.DOM_DELTA_PIXEL,
      deltaY,
      deltaX
    })
  )
}

describe('attachSidebarOverscroll', () => {
  let cleanup: (() => void) | undefined

  beforeEach(() => {
    vi.useFakeTimers()
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockReturnValue({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn()
      })
    })
  })

  afterEach(() => {
    cleanup?.()
    cleanup = undefined
    document.body.innerHTML = ''
    vi.useRealTimers()
  })

  it('caps displacement and springs back to 0 without pointerleave on non-overflowing list', () => {
    const { root, content } = createSidebarFixture({ clientHeight: 450, scrollHeight: 450 })
    cleanup = attachSidebarOverscroll(root)

    for (let i = 0; i < 12; i++) {
      dispatchWheel(content, -50)
      vi.advanceTimersByTime(16)
    }

    const peak = parseTranslateY(content)
    expect(peak).toBeGreaterThan(10)
    expect(peak).toBeLessThanOrEqual(40)

    // Mouse stays stationary — no pointerleave fired.
    vi.advanceTimersByTime(700)
    expect(content.style.translate).toBe('')
  })

  it('does not stay frozen at peak during a long macOS trackpad momentum tail', () => {
    const { root, content } = createSidebarFixture({ clientHeight: 450, scrollHeight: 450 })
    cleanup = attachSidebarOverscroll(root)

    // Active flick
    for (const dy of [-50, -55, -45, -30, -20]) {
      dispatchWheel(content, dy)
      vi.advanceTimersByTime(16)
    }
    const peak = parseTranslateY(content)
    expect(peak).toBeGreaterThan(15)

    // Long decaying momentum tail (30 frames @ 32ms = 960ms)
    const tail = [
      -12, -8, -5, -3, -2.5, -2, -1.8, -1.5, -1.2, -1, -1, -0.8, -0.7, -0.6, -0.5, -0.5, -0.4, -0.4,
      -0.3, -0.3, -0.2, -0.2, -0.2, -0.2, -0.1, -0.1, -0.1, -0.1, -0.1, -0.1
    ]
    for (const dy of tail) {
      dispatchWheel(content, dy)
      vi.advanceTimersByTime(32)
    }

    // Must already have snapped back to 0 while the tail is still trickling, not frozen at peak.
    expect(content.style.translate).toBe('')
  })

  it('resumes smoothly without teleporting when a strong wheel arrives mid-spring', () => {
    const { root, content } = createSidebarFixture({ clientHeight: 450, scrollHeight: 450 })
    cleanup = attachSidebarOverscroll(root)

    for (let i = 0; i < 8; i++) {
      dispatchWheel(content, -40)
      vi.advanceTimersByTime(16)
    }
    // Wait for releaseTimer (64ms) + a few spring frames so it is mid-return
    vi.advanceTimersByTime(110)
    const midSpring = parseTranslateY(content)
    expect(midSpring).toBeGreaterThan(5)

    // Strong same-direction pull mid-spring must increase from midSpring, never jump to ~0
    dispatchWheel(content, -20)
    const resumed = parseTranslateY(content)
    expect(resumed).toBeGreaterThan(midSpring)

    vi.advanceTimersByTime(700)
    expect(content.style.translate).toBe('')
  })

  it('unwinds smoothly on reverse wheel and clears immediately when normal scroll resumes', () => {
    const { root, list, content } = createSidebarFixture({
      clientHeight: 400,
      scrollHeight: 1200,
      scrollTop: 0
    })
    cleanup = attachSidebarOverscroll(root)

    for (let i = 0; i < 5; i++) {
      dispatchWheel(content, -40)
      vi.advanceTimersByTime(16)
    }
    expect(parseTranslateY(content)).toBeGreaterThan(10)

    // Scrolling down into overflowing list immediately clears overscroll
    dispatchWheel(content, 30)
    expect(content.style.translate).toBe('')

    // Jump to bottom and overscroll down
    list.scrollTop = 800
    for (let i = 0; i < 6; i++) {
      dispatchWheel(content, 40)
      vi.advanceTimersByTime(16)
    }
    expect(parseTranslateY(content)).toBeLessThan(-10)

    vi.advanceTimersByTime(700)
    expect(content.style.translate).toBe('')
  })
})
