import { measureVisibleChatColumns, type ChatColumnMeasurement } from './sidebar-chat-flight-source'
import {
  prepareSidebarChatReflow,
  type SidebarChatEndpoint,
  type SidebarChatReflow
} from './sidebar-chat-reflow'

export type SidebarFlightSide = 'left' | 'right'
const activeTokens: Record<SidebarFlightSide, Set<symbol>> = { left: new Set(), right: new Set() }
const movingBackdrops = new Set<HTMLElement>()

function suspendMovingBackdrops(side: SidebarFlightSide): void {
  const selectors = fluidFlightCleanup.size
    ? []
    : ['[data-chat-tab-body]', '[data-tab-group-body-id]']
  if (side === 'right') {
    selectors.push('[data-right-sidebar-body-card]', '[data-right-sidebar-pill-track]')
  }
  if (!selectors.length) {
    return
  }
  for (const el of document.querySelectorAll<HTMLElement>(selectors.join(','))) {
    if (!movingBackdrops.has(el)) {
      movingBackdrops.add(el)
      el.setAttribute('data-sidebar-moving-backdrop', '')
    }
  }
}
const readerAnchors = new WeakMap<HTMLElement, AbortController>()
export function sidebarOwnsReadingPosition(scroller: HTMLElement | null): boolean {
  return scroller !== null && readerAnchors.has(scroller)
}

export function releaseSidebarReadingPosition(scroller: HTMLElement | null): void {
  if (scroller) {
    readerAnchors.get(scroller)?.abort()
  }
}

const fluidFlightCleanup = new Map<HTMLElement, () => void>()
const settleListeners = new Set<() => void>()
let settleRafId: number | null = null
function beginChatReflow(
  column: HTMLElement,
  scroller: HTMLElement,
  restore: () => void,
  reflow: SidebarChatReflow | undefined,
  retire: () => void
): () => void {
  const events = new AbortController()
  const following = reflow?.following
  let settleFrame: number | undefined
  const release = (): void => events.abort()
  // ResizeObserver runs after the shared document-flow layout and before the frame is painted.
  const observer = new ResizeObserver(() => {
    reflow?.update()
    restore()
    reflow?.sample()
    following?.advance(!reflow)
  })
  observer.observe(column)
  observer.observe(scroller)
  readerAnchors.get(scroller)?.abort()
  readerAnchors.set(scroller, events)
  events.signal.addEventListener(
    'abort',
    () => {
      observer.disconnect()
      if (settleFrame !== undefined) {
        cancelAnimationFrame(settleFrame)
      }
      reflow?.clear()
      reflow = undefined
      following?.clear()
      retire()
      if (readerAnchors.get(scroller) === events) {
        readerAnchors.delete(scroller)
      }
    },
    { once: true }
  )
  for (const event of ['wheel', 'pointerdown', 'keydown', 'touchstart']) {
    scroller.addEventListener(event, release, {
      signal: events.signal,
      passive: true,
      capture: true
    })
  }
  window.addEventListener('resize', release, { signal: events.signal })
  reflow?.update()
  const settle = (): void => {
    if (!events.signal.aborted && !isSidebarAnimationInFlight()) {
      reflow?.update(true)
      restore()
      if (reflow?.sample()) {
        following?.advance()
        settleFrame = requestAnimationFrame(settle)
        return
      }
      reflow?.clear()
      reflow = undefined
      restore()
      if (following?.advance(true)) {
        settleFrame = requestAnimationFrame(settle)
        return
      }
      retire()
      // The virtualizer publishes its final sizes at settlement. Keep its scroll compensation
      // disabled until that commit and its ResizeObserver delivery have both reached paint.
      requestAnimationFrame(() => {
        if (!events.signal.aborted) {
          restore()
          requestAnimationFrame(release)
        }
      })
    }
  }
  return () => {
    if (settleFrame !== undefined) {
      cancelAnimationFrame(settleFrame)
    }
    settle()
  }
}

function anchorVisibleChatColumns(
  premeasured?: readonly ChatColumnMeasurement[],
  endpoint?: SidebarChatEndpoint
): void {
  const available = (premeasured ?? measureVisibleChatColumns()).filter(
    ({ column }) => column.isConnected && !fluidFlightCleanup.has(column)
  )
  const reflows = endpoint && prepareSidebarChatReflow(available, endpoint)
  for (const { column, scroller, restore } of available) {
    const finish = beginChatReflow(column, scroller, restore, reflows?.get(column), () => {
      if (fluidFlightCleanup.get(column) === finish) {
        fluidFlightCleanup.delete(column)
      }
    })
    fluidFlightCleanup.set(column, finish)
  }
}

export const isSidebarAnimationInFlight = (): boolean =>
  activeTokens.left.size > 0 || activeTokens.right.size > 0
export function onSidebarAnimationSettled(listener: () => void): () => void {
  settleListeners.add(listener)
  return () => settleListeners.delete(listener)
}

export type SidebarFlightHandle = {
  release: () => void
}

export function beginSidebarAnimationFlight(
  side: SidebarFlightSide,
  premeasured?: readonly ChatColumnMeasurement[],
  endpoint?: SidebarChatEndpoint
): SidebarFlightHandle {
  if (settleRafId !== null && typeof window !== 'undefined') {
    window.cancelAnimationFrame(settleRafId)
    settleRafId = null
  }
  const token = Symbol(side)
  activeTokens[side].add(token)
  anchorVisibleChatColumns(premeasured, endpoint)
  suspendMovingBackdrops(side)
  let released = false
  const flushSettled = (): void => {
    settleRafId = null
    if (!isSidebarAnimationInFlight()) {
      settleListeners.forEach((fn) => fn())
    }
  }
  return {
    release: () => {
      if (released || !activeTokens[side].delete(token)) {
        return
      }
      released = true
      if (!isSidebarAnimationInFlight() && settleRafId === null) {
        for (const finish of fluidFlightCleanup.values()) {
          finish()
        }
        for (const el of movingBackdrops) {
          el.removeAttribute('data-sidebar-moving-backdrop')
        }
        movingBackdrops.clear()
        const raf = typeof window !== 'undefined' ? window.requestAnimationFrame : undefined
        settleRafId = raf ? raf(flushSettled) : (flushSettled(), null)
      }
    }
  }
}
