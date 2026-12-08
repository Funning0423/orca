// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { attachVerticalOverscroll } from './vertical-overscroll-bounce'

function makeScrollViewport(scrollTop: number, scrollHeight: number, clientHeight: number) {
  const root = document.createElement('div')
  const viewport = document.createElement('div')
  viewport.setAttribute('data-slot', 'scroll-area-viewport')
  Object.defineProperty(viewport, 'clientHeight', { value: clientHeight, configurable: true })
  Object.defineProperty(viewport, 'scrollHeight', { value: scrollHeight, configurable: true })
  let currentTop = scrollTop
  Object.defineProperty(viewport, 'scrollTop', {
    get: () => currentTop,
    set: (v: number) => {
      currentTop = v
    },
    configurable: true
  })
  const content = document.createElement('div')
  const row = document.createElement('div')
  content.appendChild(row)
  viewport.appendChild(content)
  root.appendChild(viewport)
  document.body.appendChild(root)
  return { root, viewport, content, row, setScrollTop: (v: number) => (currentTop = v) }
}

describe('attachVerticalOverscroll', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      media: '',
      addEventListener: () => {},
      removeEventListener: () => {}
    }))
  })

  afterEach(() => {
    document.body.innerHTML = ''
    vi.unstubAllGlobals()
  })

  it('rubber-bands Radix scroll-area viewports at top and bottom bounds and clears when scrolling inward', () => {
    const { root, viewport, content, row, setScrollTop } = makeScrollViewport(0, 800, 300)
    const detach = attachVerticalOverscroll(root)

    // Overscroll upward at top bound pulls content downward (positive translate Y).
    row.dispatchEvent(new WheelEvent('wheel', { deltaY: -40, bubbles: true }))
    expect(content.style.translate).toMatch(/^0px [1-9]\d*(?:\.\d+)?px$/)

    // Scrolling downward away from top clears overscroll immediately.
    row.dispatchEvent(new WheelEvent('wheel', { deltaY: 20, bubbles: true }))
    expect(content.style.translate).toBe('')

    // Jump to bottom and overscroll downward pulls content upward (negative translate Y).
    setScrollTop(500)
    row.dispatchEvent(new WheelEvent('wheel', { deltaY: 40, bubbles: true }))
    expect(content.style.translate).toMatch(/^0px -[1-9]\d*(?:\.\d+)?px$/)

    // Scroll event moving away from bottom clears overscroll.
    setScrollTop(450)
    viewport.dispatchEvent(new Event('scroll'))
    expect(content.style.translate).toBe('')

    detach()
  })

  it('ignores wheel events inside terminal (.xterm) surfaces', () => {
    const { root, content, row } = makeScrollViewport(0, 800, 300)
    const xterm = document.createElement('div')
    xterm.className = 'xterm'
    const cell = document.createElement('span')
    xterm.appendChild(cell)
    row.appendChild(xterm)
    const detach = attachVerticalOverscroll(root)

    cell.dispatchEvent(new WheelEvent('wheel', { deltaY: -40, bubbles: true }))
    expect(content.style.translate).toBe('')

    detach()
  })
})
