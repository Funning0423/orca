import { useCallback, useRef } from 'react'
import {
  isSidebarAnimationInFlight,
  onSidebarAnimationSettled
} from '@/app-shell/chrome/sidebar-animation-flight'

export function useMeasuredWidth(onWidth: (width: number | null) => void) {
  const observerRef = useRef<ResizeObserver | null>(null)
  const unsubscribeRef = useRef<(() => void) | null>(null)
  const widthRef = useRef<number | null>(null)

  return useCallback(
    (node: HTMLDivElement | null) => {
      observerRef.current?.disconnect()
      observerRef.current = null
      unsubscribeRef.current?.()
      unsubscribeRef.current = null

      const commitWidth = (width: number | null): void => {
        if (Object.is(widthRef.current, width)) {
          return
        }
        widthRef.current = width
        onWidth(width)
      }

      if (!node || typeof ResizeObserver === 'undefined') {
        commitWidth(node ? node.getBoundingClientRect().width : null)
        return
      }

      let deferredDuringFlight = false
      const updateWidth = (): void => {
        if (isSidebarAnimationInFlight()) {
          deferredDuringFlight = true
          return
        }
        commitWidth(node.getBoundingClientRect().width)
      }
      updateWidth()
      const observer = new ResizeObserver(updateWidth)
      observer.observe(node)
      observerRef.current = observer
      unsubscribeRef.current = onSidebarAnimationSettled(() => {
        if (deferredDuringFlight && node.isConnected) {
          deferredDuringFlight = false
          commitWidth(node.getBoundingClientRect().width)
        }
      })
    },
    [onWidth]
  )
}
