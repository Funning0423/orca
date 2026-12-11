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
  { column, scroller, anchor, restore }: ChatColumnMeasurement,
  reflow: SidebarChatReflow | undefined,
  retire: () => void
): () => void {
  const events = new AbortController()
  const following = reflow?.following
  let settleFrame: number | undefined
  const release = (): void => events.abort()
  let ownedScroll = scroller.scrollTop
  const ownsScroll = (): boolean =>
    scroller.scrollTop === ownedScroll ||
    (restore.pinned === true &&
      scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop <= 1)
  const current = (records = changes.takeRecords()): boolean => {
    if (events.signal.aborted) {
      return false
    }
    if (
      !scroller.isConnected ||
      !scroller.contains(column) ||
      !ownsScroll() ||
      records.some(({ target }) => column.contains(target)) ||
      (anchor &&
        (!column.contains(anchor.block) || !anchor.block.contains(anchor.range.startContainer)))
    ) {
      release()
      return false
    }
    return true
  }
  const restorePosition = (): void => {
    restore()
    ownedScroll = scroller.scrollTop
  }
  const observer = new ResizeObserver(() => {
    if (!current()) {
      return
    }
    reflow?.update()
    restorePosition()
    reflow?.sample()
    following?.advance(!reflow)
  })
  const changes: MutationObserver = new MutationObserver((records) => current(records))
  // A retained view can disappear through any ancestor, without a change inside the column.
  changes.observe(column, { childList: true, characterData: true, subtree: true })
  for (let parent = column.parentElement; parent; parent = parent.parentElement) {
    changes.observe(parent, { childList: true })
  }
  observer.observe(column)
  observer.observe(scroller)
  readerAnchors.get(scroller)?.abort()
  readerAnchors.set(scroller, events)
  events.signal.addEventListener(
    'abort',
    () => {
      observer.disconnect()
      changes.disconnect()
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
  scroller.addEventListener(
    'scroll',
    () => {
      if (!ownsScroll()) {
        release()
      }
    },
    { signal: events.signal, passive: true }
  )
  window.addEventListener('resize', release, { signal: events.signal })
  reflow?.update()
  const settle = (): void => {
    if (current() && !isSidebarAnimationInFlight()) {
      reflow?.update(true)
      restorePosition()
      if (reflow?.sample()) {
        following?.advance()
        settleFrame = requestAnimationFrame(settle)
        return
      }
      reflow?.clear()
      reflow = undefined
      restorePosition()
      if (following?.advance(true)) {
        settleFrame = requestAnimationFrame(settle)
        return
      }
      retire()
      // The virtualizer publishes its final sizes at settlement. Keep its scroll compensation
      // disabled until that commit and its ResizeObserver delivery have both reached paint.
      settleFrame = requestAnimationFrame(() => {
        if (current()) {
          restorePosition()
          settleFrame = requestAnimationFrame(release)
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
  for (const measurement of available) {
    const { column } = measurement
    const finish = beginChatReflow(measurement, reflows?.get(column), () => {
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
