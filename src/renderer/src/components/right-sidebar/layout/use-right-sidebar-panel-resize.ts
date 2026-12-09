import { useEffect, useLayoutEffect, useRef } from 'react'
import { useSidebarResize } from '@/hooks/useSidebarResize'
import {
  beginSidebarAnimationFlight,
  type SidebarFlightHandle
} from '@/app-shell/chrome/sidebar-animation-flight'
import { useWindowWidth } from './use-window-width'
import {
  clampRightSidebarPanelWidth,
  computeMaxRightSidebarPanelWidth,
  RIGHT_SIDEBAR_MIN_WIDTH
} from './right-sidebar-width'

function clearInlinePanelWidth(container: HTMLDivElement): void {
  container.style.width = ''
}

function markRightSidebarContainerAnimating(container: HTMLDivElement, active: boolean): void {
  if (active) {
    container.setAttribute('data-right-sidebar-animating', 'true')
  } else {
    container.removeAttribute('data-right-sidebar-animating')
  }
}

export function useRightSidebarPanelResize({
  isOpen,
  width,
  activityBarSideWidth,
  stacked,
  setWidth
}: {
  isOpen: boolean
  width: number
  activityBarSideWidth: number
  stacked: boolean
  setWidth: (width: number) => void
}) {
  const windowWidth = useWindowWidth()
  const renderedRightSidebarWidth = clampRightSidebarPanelWidth(
    width,
    windowWidth,
    activityBarSideWidth
  )
  const { containerRef, isResizing, onResizeStart } = useSidebarResize<HTMLDivElement>({
    isOpen,
    width: renderedRightSidebarWidth,
    minWidth: RIGHT_SIDEBAR_MIN_WIDTH,
    maxWidth: computeMaxRightSidebarPanelWidth(windowWidth, activityBarSideWidth),
    deltaSign: -1,
    renderedExtraWidth: activityBarSideWidth,
    applyRenderedSize: stacked ? clearInlinePanelWidth : undefined,
    setWidth
  })
  const previousOpenRef = useRef(isOpen)
  const timerRef = useRef<number | null>(null)
  const flightRef = useRef<SidebarFlightHandle | null>(null)

  useLayoutEffect(() => {
    const container = containerRef.current
    if (!container || previousOpenRef.current === isOpen) {
      return
    }
    previousOpenRef.current = isOpen
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      markRightSidebarContainerAnimating(container, false)
      flightRef.current?.release()
      flightRef.current = null
      return
    }
    // Read/lock chat column widths BEFORE mutating animating attributes so we avoid a forced reflow on frame 0.
    if (!flightRef.current) {
      flightRef.current = beginSidebarAnimationFlight('right')
    }
    markRightSidebarContainerAnimating(container, true)
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      markRightSidebarContainerAnimating(container, false)
      flightRef.current?.release()
      flightRef.current = null
    }, 280)
  }, [containerRef, isOpen])

  useEffect(
    () => () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
      if (containerRef.current) {
        markRightSidebarContainerAnimating(containerRef.current, false)
      }
      flightRef.current?.release()
      flightRef.current = null
    },
    [containerRef]
  )

  return {
    renderedRightSidebarWidth,
    containerRef,
    isResizing,
    onResizeStart
  }
}
