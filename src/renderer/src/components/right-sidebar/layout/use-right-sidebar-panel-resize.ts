import { useLayoutEffect, useRef } from 'react'
import { useSidebarResize } from '@/hooks/useSidebarResize'
import { useWindowWidth } from './use-window-width'
import {
  clampRightSidebarPanelWidth,
  computeMaxRightSidebarPanelWidth,
  RIGHT_SIDEBAR_MIN_WIDTH
} from './right-sidebar-width'

function clearInlinePanelWidth(container: HTMLDivElement): void {
  container.style.width = ''
}

function setRightSidebarAnimating(container: HTMLDivElement, active: boolean): void {
  if (active) {
    container.setAttribute('data-right-sidebar-animating', 'true')
    document.documentElement.setAttribute('data-right-sidebar-animating', 'true')
  } else {
    container.removeAttribute('data-right-sidebar-animating')
    document.documentElement.removeAttribute('data-right-sidebar-animating')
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
  useLayoutEffect(() => {
    const container = containerRef.current
    if (!container || previousOpenRef.current === isOpen) {
      return
    }
    previousOpenRef.current = isOpen
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setRightSidebarAnimating(container, false)
      return
    }
    setRightSidebarAnimating(container, true)
    const timer = window.setTimeout(() => {
      setRightSidebarAnimating(container, false)
    }, 280)
    return () => {
      window.clearTimeout(timer)
      setRightSidebarAnimating(container, false)
    }
  }, [containerRef, isOpen])
  return {
    renderedRightSidebarWidth,
    containerRef,
    isResizing,
    onResizeStart
  }
}
