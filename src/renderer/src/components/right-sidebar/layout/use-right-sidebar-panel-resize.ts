import { useCallback, useEffect, useRef } from 'react'
import { useSidebarResize } from '@/hooks/useSidebarResize'
import {
  beginSidebarAnimationFlight,
  cancelSidebarChatEndpoints,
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
  const finishFlight = useCallback(() => {
    stopWatching.current?.()
    stopWatching.current = null
    flightRef.current?.release()
    flightRef.current = null
  }, [])

  const handleBeforeOpenChange = useCallback(
    (container: HTMLDivElement, nextOpen: boolean) => {
      stopWatching.current?.()
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        finishFlight()
        return
      }
      if (!flightRef.current) {
        const style = getComputedStyle(container)
        const duration = style.getPropertyValue('--orca-sidebar-duration').trim()
        flightRef.current = beginSidebarAnimationFlight(
          'right',
          consumePremeasuredChatColumnWidths(),
          stacked
            ? undefined
            : {
                container,
                targetWidth: nextOpen ? renderedRightSidebarWidth + activityBarSideWidth : 0,
                duration: Number.parseFloat(duration) * (duration.endsWith('ms') ? 1 : 1000),
                easing: style.getPropertyValue('--orca-sidebar-ease').trim()
              }
        )
      } else {
        cancelSidebarChatEndpoints()
      }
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
    [activityBarSideWidth, finishFlight, renderedRightSidebarWidth, stacked]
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
    onResizeStart: (event: React.MouseEvent) => {
      cancelSidebarChatEndpoints()
      onResizeStart(event)
    }
  }
}
