import { useCallback, useEffect, useRef } from 'react'
import { useSidebarResize } from '@/hooks/useSidebarResize'
import {
  beginSidebarAnimationFlight,
  type SidebarFlightHandle
} from '@/app-shell/chrome/sidebar-animation-flight'
import { consumePremeasuredChatColumnWidths } from '@/app-shell/chrome/sidebar-toggle-snapshot'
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
  const shellContent = document.querySelector('[data-workspace-shell-content]')
  if (active) {
    container.setAttribute('data-right-sidebar-flight', 'true')
    shellContent?.setAttribute('data-right-sidebar-flight', 'true')
  } else {
    container.removeAttribute('data-right-sidebar-flight')
    shellContent?.removeAttribute('data-right-sidebar-flight')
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
  const timerRef = useRef<number | null>(null)
  const flightRef = useRef<SidebarFlightHandle | null>(null)
  const handleBeforeOpenChange = useCallback((container: HTMLDivElement) => {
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
    // Lock chat column widths BEFORE useSidebarResize writes container.style.width (consume clean-DOM pre-read to avoid sync reflow).
    if (!flightRef.current) {
      flightRef.current = beginSidebarAnimationFlight('right', consumePremeasuredChatColumnWidths())
    }
    markRightSidebarContainerAnimating(container, true)
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      markRightSidebarContainerAnimating(container, false)
      flightRef.current?.release()
      flightRef.current = null
    }, 280)
  }, [])
  const { containerRef, isResizing, onResizeStart } = useSidebarResize<HTMLDivElement>({
    isOpen,
    width: renderedRightSidebarWidth,
    minWidth: RIGHT_SIDEBAR_MIN_WIDTH,
    maxWidth: computeMaxRightSidebarPanelWidth(windowWidth, activityBarSideWidth),
    deltaSign: -1,
    renderedExtraWidth: activityBarSideWidth,
    applyRenderedSize: stacked ? clearInlinePanelWidth : undefined,
    beforeOpenChangeWidthApply: handleBeforeOpenChange,
    setWidth
  })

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
