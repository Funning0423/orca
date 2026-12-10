import { useEffect, type RefObject } from 'react'
import {
  isSidebarAnimationInFlight,
  onSidebarAnimationSettled
} from '@/app-shell/chrome/sidebar-animation-flight'
import { observeBubbleEndpoints } from '@/app-shell/chrome/sidebar-bubble-endpoints'
import { geometryOf, type ScrollGeometry } from './native-chat-autoscroll'

export function useNativeChatTranscriptResize({
  scrollRef,
  contentRef,
  isVisibleRef,
  observeResize,
  followingRef,
  scrollToEndWhenMeasurable,
  syncScrollState
}: {
  scrollRef: RefObject<HTMLDivElement | null>
  contentRef: RefObject<HTMLDivElement | null>
  isVisibleRef: RefObject<boolean>
  observeResize: (geometry: ScrollGeometry) => void
  followingRef: RefObject<boolean>
  scrollToEndWhenMeasurable: () => void
  syncScrollState: () => ScrollGeometry | null
}) {
  useEffect(() => {
    const element = scrollRef.current
    if (!element || typeof ResizeObserver === 'undefined') {
      return
    }
    const stopPreparing = observeBubbleEndpoints(element, isSidebarAnimationInFlight)
    let deferredDuringFlight = false
    const handleResize = (): void => {
      if (!isVisibleRef.current) {
        return
      }
      if (isSidebarAnimationInFlight()) {
        deferredDuringFlight = true
        return
      }
      observeResize(geometryOf(element))
      // Growth, an opened row included, keeps a following reader at the end.
      if (followingRef.current) {
        scrollToEndWhenMeasurable()
      }
      syncScrollState()
    }
    const observer = new ResizeObserver(handleResize)
    // Observe content growth as well as viewport reflows; fixed viewport size misses streaming height changes.
    observer.observe(element)
    if (contentRef.current) {
      observer.observe(contentRef.current)
      // Its padded frame's border box too: end room a floating worker pill reserves is padding.
      const frame = contentRef.current.parentElement
      if (frame && frame !== element) {
        observer.observe(frame, { box: 'border-box' })
      }
    }
    const unsubscribeSettled = onSidebarAnimationSettled(() => {
      if (deferredDuringFlight && element.isConnected) {
        deferredDuringFlight = false
        handleResize()
      }
    })
    return () => {
      stopPreparing()
      unsubscribeSettled()
      observer.disconnect()
    }
  }, [
    contentRef,
    scrollRef,
    scrollToEndWhenMeasurable,
    syncScrollState,
    isVisibleRef,
    observeResize,
    followingRef
  ])
}
