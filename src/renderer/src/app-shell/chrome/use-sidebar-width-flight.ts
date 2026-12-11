import { useCallback, useEffect, useRef } from 'react'
import {
  beginSidebarAnimationFlight,
  type SidebarFlightHandle,
  type SidebarFlightSide
} from './sidebar-animation-flight'
import { consumePremeasuredChatColumns } from './sidebar-toggle-snapshot'

export function useSidebarWidthFlight(
  side: SidebarFlightSide,
  expandedWidth: number | undefined,
  collapsedWidth = 0
) {
  const stopWatching = useRef<(() => void) | null>(null)
  const flightRef = useRef<SidebarFlightHandle | null>(null)
  const finishFlight = useCallback(() => {
    stopWatching.current?.()
    stopWatching.current = null
    flightRef.current?.release()
    flightRef.current = null
  }, [])

  useEffect(() => finishFlight, [finishFlight])

  return useCallback(
    (container: HTMLElement, nextOpen: boolean) => {
      stopWatching.current?.()
      if (
        container.dataset.sidebarWidthOwner === 'external' ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        finishFlight()
        return
      }
      if (!flightRef.current) {
        flightRef.current = beginSidebarAnimationFlight(
          side,
          consumePremeasuredChatColumns(),
          expandedWidth === undefined
            ? undefined
            : {
                panel: container,
                width: nextOpen ? expandedWidth : collapsedWidth
              }
        )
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
    [collapsedWidth, expandedWidth, finishFlight, side]
  )
}
