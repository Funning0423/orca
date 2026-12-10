import { measureVisibleChatColumns, type ChatColumnMeasurement } from './sidebar-chat-flight-source'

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
  width: number,
  outside: HTMLElement[],
  restore: () => void
): () => void {
  const events = new AbortController()
  const release = (): void => events.abort()
  // ResizeObserver runs after the shared document-flow layout and before the frame is painted.
  const observer = new ResizeObserver(restore)
  observer.observe(column)
  readerAnchors.get(scroller)?.abort()
  readerAnchors.set(scroller, events)
  for (const row of outside) {
    row.style.width = `${width}px`
  }
  const unlockRows = (): void => {
    for (const row of outside) {
      row.style.removeProperty('width')
    }
    outside.length = 0
  }
  events.signal.addEventListener(
    'abort',
    () => {
      observer.disconnect()
      if (outside.length && scroller.isConnected) {
        unlockRows()
        restore()
      }
      readerAnchors.delete(scroller)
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
  return () => {
    if (!events.signal.aborted) {
      unlockRows()
      restore()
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
}

function anchorVisibleChatColumns(premeasured?: readonly ChatColumnMeasurement[]): void {
  for (const { column, scroller, width, restore, outside } of premeasured ??
    measureVisibleChatColumns()) {
    if (column.isConnected && !fluidFlightCleanup.has(column)) {
      fluidFlightCleanup.set(column, beginChatReflow(column, scroller, width, outside, restore))
    }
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
  premeasured?: readonly ChatColumnMeasurement[]
): SidebarFlightHandle {
  if (settleRafId !== null && typeof window !== 'undefined') {
    window.cancelAnimationFrame(settleRafId)
    settleRafId = null
  }
  const token = Symbol(side)
  activeTokens[side].add(token)
  anchorVisibleChatColumns(premeasured)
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
        fluidFlightCleanup.clear()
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
