import {
  readChatFlightSource,
  type ChatColumnMeasurement,
  type ChatFlightSource
} from './sidebar-chat-flight-source'
import { smoothBubbleRewrap } from './sidebar-bubble-rewrap'
import type { SidebarDestination } from './sidebar-bubble-endpoints'
import { captureReadingPosition } from './sidebar-chat-reading-position'

export type SidebarFlightSide = 'left' | 'right'
const activeTokens: Record<SidebarFlightSide, Set<symbol>> = { left: new Set(), right: new Set() }
const movingBackdrops = new Set<HTMLElement>()

function suspendMovingBackdrops(side: SidebarFlightSide): void {
  const selectors = document.querySelector('[data-chat-reflow]')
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
const chatLockHolders = new Set<symbol>()
const lockedColumns = new Set<HTMLElement>()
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
function findChatScroller(column: HTMLElement): HTMLElement | null {
  for (
    let el = column.parentElement;
    el && el !== document.documentElement;
    el = el.parentElement
  ) {
    if (/(auto|scroll|overlay)/.test(getComputedStyle(el).overflowY) && el.clientHeight > 0) {
      return el
    }
  }
  return null
}

function beginChatReflow(
  column: HTMLElement,
  scroller: HTMLElement,
  destination?: SidebarDestination,
  prepared?: ChatFlightSource
): () => void {
  const events = new AbortController()
  const source =
    destination &&
    (prepared?.element === destination.element
      ? prepared
      : readChatFlightSource(
          column,
          scroller,
          destination.element,
          column.getBoundingClientRect().width
        ))
  const restore = source?.restore ?? captureReadingPosition(scroller, column)
  let cleanupGeometry =
    destination && source
      ? smoothBubbleRewrap(column, source, destination, () => events.abort())
      : undefined
  const stopSmoothing = () => {
    cleanupGeometry?.()
    cleanupGeometry = undefined
  }
  readerAnchors.get(scroller)?.abort()
  const observer = new ResizeObserver(restore)
  observer.observe(column)
  observer.observe(scroller)
  readerAnchors.set(scroller, events)
  events.signal.addEventListener(
    'abort',
    () => {
      observer.disconnect()
      stopSmoothing()
      readerAnchors.delete(scroller)
    },
    { once: true }
  )
  const releaseAnchor = (): void => events.abort()
  scroller.addEventListener(
    'pointermove',
    (event) => {
      if (event.movementX || event.movementY) {
        releaseAnchor()
      }
    },
    { signal: events.signal, capture: true, passive: true }
  )
  for (const event of ['wheel', 'pointerdown', 'keydown', 'touchstart']) {
    scroller.addEventListener(event, releaseAnchor, {
      signal: events.signal,
      passive: true,
      capture: true
    })
  }
  return () => {
    stopSmoothing()
    const restoreAfterUnlock = events.signal.aborted
      ? captureReadingPosition(scroller, column)
      : restore
    restoreAfterUnlock()
    // Row measurements arrive after layout. Hold the same reader through the virtualizer's commit.
    requestAnimationFrame(() => {
      if (!events.signal.aborted && !isSidebarAnimationInFlight()) {
        restore()
        requestAnimationFrame(() => {
          if (!events.signal.aborted && !isSidebarAnimationInFlight()) {
            restore()
          }
          releaseAnchor()
        })
      } else {
        releaseAnchor()
      }
    })
  }
}

export function unlockColumnsWithScrollAnchor(columns: Iterable<HTMLElement>): void {
  const snaps = Array.from(columns, (col) => {
    const cleanup = fluidFlightCleanup.get(col)
    const scroller = col.isConnected && !cleanup ? findChatScroller(col) : null
    return {
      col,
      cleanup,
      restore: scroller ? captureReadingPosition(scroller, col) : null,
      beforeLeft: !cleanup && col.isConnected ? col.getBoundingClientRect().left : null
    }
  })
  for (const { col, cleanup } of snaps) {
    cleanup?.()
    fluidFlightCleanup.delete(col)
    col.style.removeProperty('--orca-anim-locked-width')
    col.removeAttribute('data-orca-anim-width-locked')
    col.removeAttribute('data-orca-anim-glide-x')
    col.style.removeProperty('transform')
  }
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  for (const { col, restore, beforeLeft } of snaps) {
    restore?.()
    if (!reduced && beforeLeft !== null && col.isConnected && typeof col.animate === 'function') {
      const dx = col.getBoundingClientRect().left - beforeLeft
      if (Math.abs(dx) >= 1 && Math.abs(dx) <= 160) {
        col.animate(
          [
            { transform: `translate3d(${(-dx).toFixed(2)}px, 0, 0)` },
            { transform: 'translate3d(0, 0, 0)' }
          ],
          { duration: 130, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }
        )
      }
    }
  }
}

function lockVisibleChatColumns(
  premeasured?: readonly ChatColumnMeasurement[],
  destination?: SidebarDestination
): void {
  if (lockedColumns.size > 0) {
    for (const column of lockedColumns) {
      releaseSidebarReadingPosition(column.closest('[data-native-chat-scroll]'))
    }
    return
  }
  const cols =
    premeasured ??
    Array.from(
      document.querySelectorAll<HTMLElement>('[data-native-chat-transcript-column]'),
      (c): ChatColumnMeasurement => [c, c.getBoundingClientRect().width]
    )
  for (const [col, w, takeSource] of cols) {
    if (col.isConnected && w > 0 && col.checkVisibility?.({ visibilityProperty: true }) !== false) {
      const scroller = col.closest<HTMLElement>('[data-native-chat-scroll]')
      if (scroller) {
        fluidFlightCleanup.set(col, beginChatReflow(col, scroller, destination, takeSource?.()))
      } else {
        col.style.setProperty('--orca-anim-locked-width', `${w}px`)
        col.setAttribute('data-orca-anim-width-locked', 'true')
      }
      lockedColumns.add(col)
    }
  }
}

function maybeUnlockChatColumns(): void {
  if (chatLockHolders.size === 0 && lockedColumns.size > 0) {
    const list = Array.from(lockedColumns)
    lockedColumns.clear()
    unlockColumnsWithScrollAnchor(list)
  }
}

export const isSidebarAnimationInFlight = (): boolean =>
  activeTokens.left.size > 0 || activeTokens.right.size > 0
export const hasLockedChatColumns = (): boolean => lockedColumns.size > 0
export function onSidebarAnimationSettled(listener: () => void): () => void {
  settleListeners.add(listener)
  return () => settleListeners.delete(listener)
}

export type SidebarFlightHandle = {
  release: () => void
  releaseChatWidthLock: () => void
  ensureChatWidthLock: (premeasured?: readonly ChatColumnMeasurement[]) => void
}

export function beginSidebarAnimationFlight(
  side: SidebarFlightSide,
  premeasured?: readonly ChatColumnMeasurement[],
  destination?: SidebarDestination
): SidebarFlightHandle {
  if (settleRafId !== null && typeof window !== 'undefined') {
    window.cancelAnimationFrame(settleRafId)
    settleRafId = null
  }
  const token = Symbol(side)
  activeTokens[side].add(token)
  chatLockHolders.add(token)
  lockVisibleChatColumns(premeasured, destination)
  suspendMovingBackdrops(side)
  let released = false
  const flushSettled = (): void => {
    settleRafId = null
    if (!isSidebarAnimationInFlight()) {
      settleListeners.forEach((fn) => fn())
    }
  }
  return {
    releaseChatWidthLock: () => {
      for (const column of lockedColumns) {
        releaseSidebarReadingPosition(column.closest('[data-native-chat-scroll]'))
      }
      if (chatLockHolders.delete(token)) {
        maybeUnlockChatColumns()
      }
    },
    ensureChatWidthLock: (w?: readonly ChatColumnMeasurement[]) => {
      if (!released && !chatLockHolders.has(token)) {
        chatLockHolders.add(token)
        lockVisibleChatColumns(w, destination)
      }
    },
    release: () => {
      if (released || !activeTokens[side].delete(token)) {
        return
      }
      released = true
      chatLockHolders.delete(token)
      maybeUnlockChatColumns()
      if (!isSidebarAnimationInFlight() && settleRafId === null) {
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
