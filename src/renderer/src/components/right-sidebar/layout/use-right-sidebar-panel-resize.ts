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

const RIGHT_SIDEBAR_FLIGHT_ATTR = 'data-right-sidebar-flight'

function clearInlinePanelWidth(container: HTMLDivElement): void {
  container.style.width = ''
}

function collectRightSidebarFlightNodes(container: HTMLDivElement): HTMLElement[] {
  const nodes: HTMLElement[] = [container]
  const shellContent = document.querySelector<HTMLElement>('[data-workspace-shell-content]')
  if (shellContent && shellContent !== container) {
    nodes.push(shellContent)
  }
  return nodes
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
  const stopWatching = useRef<(() => void) | null>(null)
  const flightRef = useRef<SidebarFlightHandle | null>(null)
  const flightNodesRef = useRef<HTMLElement[]>([])

  const clearFlightAttributes = useCallback(() => {
    for (const node of flightNodesRef.current) {
      node.removeAttribute(RIGHT_SIDEBAR_FLIGHT_ATTR)
    }
    flightNodesRef.current = []
  }, [])

  const applyFlightAttributes = useCallback((container: HTMLDivElement) => {
    const nextNodes = collectRightSidebarFlightNodes(container)
    for (const prevNode of flightNodesRef.current) {
      if (!nextNodes.includes(prevNode)) {
        prevNode.removeAttribute(RIGHT_SIDEBAR_FLIGHT_ATTR)
      }
    }
    for (const node of nextNodes) {
      if (node.getAttribute(RIGHT_SIDEBAR_FLIGHT_ATTR) !== 'true') {
        node.setAttribute(RIGHT_SIDEBAR_FLIGHT_ATTR, 'true')
      }
    }
    flightNodesRef.current = nextNodes
  }, [])

  const finishFlight = useCallback(() => {
    stopWatching.current?.()
    stopWatching.current = null
    clearFlightAttributes()
    flightRef.current?.release()
    flightRef.current = null
  }, [clearFlightAttributes])

  const handleBeforeOpenChange = useCallback(
    (container: HTMLDivElement) => {
      stopWatching.current?.()
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        finishFlight()
        return
      }
      // Lock chat column widths BEFORE useSidebarResize writes container.style.width (consume clean-DOM pre-read to avoid sync reflow).
      if (!flightRef.current) {
        flightRef.current = beginSidebarAnimationFlight(
          'right',
          consumePremeasuredChatColumnWidths()
        )
      }
      applyFlightAttributes(container)
      const events = new AbortController()
      let pendingFrame = 0
      const finishIfIdle = (): void => {
        if (
          !container
            .getAnimations?.()
            .some((a) => a instanceof CSSTransition && a.transitionProperty === 'width')
        ) {
          finishFlight()
        }
      }
      const checkEnd = (event: TransitionEvent): void => {
        if (event.target !== container || event.propertyName !== 'width') {
          return
        }
        if (event.type === 'transitionend') {
          finishFlight()
        } else {
          // A reversal cancels the old transition before its replacement starts.
          pendingFrame = requestAnimationFrame(finishIfIdle)
        }
      }
      container.addEventListener('transitionend', checkEnd, { signal: events.signal })
      container.addEventListener('transitioncancel', checkEnd, { signal: events.signal })
      const fallback = window.setTimeout(finishIfIdle, 460)
      stopWatching.current = () => {
        events.abort()
        window.clearTimeout(fallback)
        window.cancelAnimationFrame(pendingFrame)
      }
    },
    [applyFlightAttributes, finishFlight]
  )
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

  useEffect(() => finishFlight, [finishFlight])

  return {
    renderedRightSidebarWidth,
    containerRef,
    isResizing,
    onResizeStart
  }
}
