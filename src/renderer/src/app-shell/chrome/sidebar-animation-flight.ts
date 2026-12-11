import { measureVisibleChatColumns, type ChatColumnMeasurement } from './sidebar-chat-flight-source'
import { prepareChatEndpoints, type ChatEndpointFlight } from './sidebar-chat-endpoints'
import type { ChatEndpointMotion } from './sidebar-chat-endpoint-geometry'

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

type ChatFlight = { finish: () => void; abort: () => void; reverse?: () => void }
const fluidFlightCleanup = new Map<HTMLElement, ChatFlight>()
const settleListeners = new Set<() => void>()
let settleRafId: number | null = null
function beginChatReflow(
  column: HTMLElement,
  scroller: HTMLElement,
  width: number,
  outside: HTMLElement[],
  restore: ChatColumnMeasurement['restore'],
  endpoints?: ChatEndpointFlight
): ChatFlight {
  const events = new AbortController()
  const originalTransform = column.style.transform
  const release = (): void => events.abort()
  // ResizeObserver runs after the shared document-flow layout and before the frame is painted.
  const observer = new ResizeObserver(() => restore(endpoints !== undefined))
  observer.observe(column)
  readerAnchors.get(scroller)?.abort()
  readerAnchors.set(scroller, events)
  if (endpoints) {
    column.setAttribute('data-chat-endpoint-transcript', '')
  }
  for (const row of outside) {
    row.style.width = `${width}px`
  }
  const unlockRows = (): void => {
    endpoints?.cleanup()
    endpoints = undefined
    for (const row of outside) {
      row.style.removeProperty('width')
    }
    outside.length = 0
  }
  events.signal.addEventListener(
    'abort',
    () => {
      observer.disconnect()
      mutations?.disconnect()
      unlockRows()
      if (column.hasAttribute('data-chat-endpoint-transcript')) {
        column.style.transform = originalTransform
        column.removeAttribute('data-chat-endpoint-transcript')
      }
      readerAnchors.delete(scroller)
    },
    { once: true }
  )
  // A new transcript revision or a removed row invalidates the measured geometry.
  const mutations =
    endpoints &&
    new MutationObserver((records) => {
      if (
        records.some(
          ({ type, addedNodes, removedNodes }) =>
            type === 'characterData' ||
            [...addedNodes, ...removedNodes].some(
              (node) =>
                !(
                  node instanceof Element &&
                  node.matches('[data-chat-endpoint-layer], [data-chat-endpoint-shell]')
                )
            )
        )
      ) {
        release()
      }
    })
  mutations?.observe(column, { childList: true, subtree: true, characterData: true })
  if (endpoints) {
    document.addEventListener(
      'pointerdown',
      ({ target }) => {
        if (target instanceof Element && target.closest('[data-sidebar-resize-handle]')) {
          release()
        }
      },
      { signal: events.signal, capture: true }
    )
  }
  window.addEventListener('resize', release, { signal: events.signal })
  for (const event of ['wheel', 'pointerdown', 'keydown', 'touchstart']) {
    scroller.addEventListener(event, release, {
      signal: events.signal,
      passive: true,
      capture: true
    })
  }
  return {
    abort: release,
    reverse: endpoints?.reverse,
    finish: () => {
      if (!events.signal.aborted) {
        mutations?.disconnect()
        unlockRows()
        restore()
        column.removeAttribute('data-chat-endpoint-transcript')
        // Keep scroll compensation disabled until the virtualizer's final measurements paint.
        requestAnimationFrame(() => {
          if (!events.signal.aborted) {
            restore()
            requestAnimationFrame(release)
          }
        })
      }
    }
  }
}

function anchorVisibleChatColumns(
  premeasured?: readonly ChatColumnMeasurement[],
  motion?: ChatEndpointMotion
): void {
  const measurements = premeasured ?? measureVisibleChatColumns()
  const available = measurements.filter(
    ({ column }) => column.isConnected && !fluidFlightCleanup.has(column)
  )
  const endpoints = motion && prepareChatEndpoints(available, motion)
  for (const { column, scroller, width, restore, outside } of available) {
    fluidFlightCleanup.set(
      column,
      beginChatReflow(column, scroller, width, outside, restore, endpoints?.get(column))
    )
  }
}

export function cancelSidebarChatEndpoints(): void {
  for (const flight of fluidFlightCleanup.values()) {
    flight.abort()
  }
  fluidFlightCleanup.clear()
}

export const isSidebarAnimationInFlight = (): boolean =>
  activeTokens.left.size > 0 || activeTokens.right.size > 0
export function onSidebarAnimationSettled(listener: () => void): () => void {
  settleListeners.add(listener)
  return () => settleListeners.delete(listener)
}

export type SidebarFlightHandle = {
  release: () => void
  reverseChat: () => void
}

export function beginSidebarAnimationFlight(
  side: SidebarFlightSide,
  premeasured?: readonly ChatColumnMeasurement[],
  motion?: ChatEndpointMotion
): SidebarFlightHandle {
  if (settleRafId !== null && typeof window !== 'undefined') {
    window.cancelAnimationFrame(settleRafId)
    settleRafId = null
  }
  const token = Symbol(side)
  if (isSidebarAnimationInFlight()) {
    cancelSidebarChatEndpoints()
    motion = undefined
  }
  activeTokens[side].add(token)
  anchorVisibleChatColumns(premeasured, motion)
  suspendMovingBackdrops(side)
  let released = false
  const flushSettled = (): void => {
    settleRafId = null
    if (!isSidebarAnimationInFlight()) {
      settleListeners.forEach((fn) => fn())
    }
  }
  return {
    reverseChat: () => fluidFlightCleanup.forEach((flight) => flight.reverse?.()),
    release: () => {
      if (released || !activeTokens[side].delete(token)) {
        return
      }
      released = true
      if (!isSidebarAnimationInFlight() && settleRafId === null) {
        for (const finish of fluidFlightCleanup.values()) {
          finish.finish()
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
