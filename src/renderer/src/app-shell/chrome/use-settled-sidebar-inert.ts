import { useEffect, useLayoutEffect, useState } from 'react'
import type React from 'react'
import {
  isSidebarAnimationInFlight,
  onSidebarAnimationSettled,
  type SidebarFlightSide
} from './sidebar-animation-flight'
import { hasRecentSidebarToggleSnapshot } from './sidebar-toggle-snapshot'

/**
 * Defer turning `open` on until an active sidebar flight settles when cached UI is already mounted,
 * so Frame 0 only paints the cached view without firing watchers/IPC/queries.
 */
export function useSettledSidebarOpen(
  open: boolean,
  deferOnReopen: boolean,
  side: SidebarFlightSide
): boolean {
  const [settledOpen, setSettledOpen] = useState(open)
  useEffect(() => {
    if (!open) {
      setSettledOpen(false)
      return
    }
    if (
      !deferOnReopen ||
      (!isSidebarAnimationInFlight() && !hasRecentSidebarToggleSnapshot(side))
    ) {
      setSettledOpen(true)
      return
    }
    let done = false
    const activate = (): void => {
      if (!done) {
        done = true
        setSettledOpen(true)
      }
    }
    const unsubscribe = onSidebarAnimationSettled(activate)
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled && !done && !isSidebarAnimationInFlight()) {
        unsubscribe()
        activate()
      }
    })
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [open, deferOnReopen, side])
  return open && settledOpen
}

/**
 * Sync DOM `inert` without forcing an O(N) inherited interactivity style walk on Frame 0 of
 * sidebar expand/collapse/reversal flights. Applies synchronously when idle (initial mount,
 * rail-page switches, reduced motion, tests) and right after active flights settle.
 */
export function useSettledSidebarInert(
  ref: React.RefObject<HTMLElement | null>,
  side: SidebarFlightSide,
  inert: boolean
): void {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || el.inert === inert) {
      return
    }
    const apply = (): void => {
      if (ref.current && ref.current.inert !== inert) {
        ref.current.inert = inert
      }
    }
    if (!isSidebarAnimationInFlight() && !hasRecentSidebarToggleSnapshot(side)) {
      apply()
      return
    }
    let settled = false
    let frame = 0
    const unsubscribe = onSidebarAnimationSettled(() => {
      if (settled) {
        return
      }
      settled = true
      unsubscribe()
      // Let the endpoint paint before changing inherited interactivity across every workspace row.
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(apply)
      })
    })
    // If a primed toggle did not start a flight (e.g. reduced-motion or non-animated path), sync right after commit.
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled && !settled && !isSidebarAnimationInFlight()) {
        settled = true
        unsubscribe()
        apply()
      }
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
      unsubscribe()
    }
  }, [ref, side, inert])
}
