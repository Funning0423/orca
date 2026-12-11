import { useCallback, useEffectEvent, useLayoutEffect, useRef } from 'react'
import {
  isSidebarAnimationInFlight,
  onSidebarAnimationSettled
} from '@/app-shell/chrome/sidebar-animation-flight'
import { findVirtualizedDomScrollAnchor } from '@/lib/list-interaction/virtualized-scrolling/virtualized-scroll-anchor-recording'
import { VIRTUALIZED_SCROLL_ANCHOR_RECORD_EVENT } from '@/lib/list-interaction/virtualized-scrolling/useVirtualizedScrollAnchor'
import { NATIVE_CHAT_FOLLOW_REARM_PX } from './native-chat-autoscroll'

const ROW = '[data-native-chat-row-key][data-index]'
const ANCHOR_IDLE_MS = 90

type ReaderAnchor = { key: string; offset: number; scrollTop: number; width: number }

function readReaderAnchor(scroll: HTMLDivElement): ReaderAnchor | null {
  const rows = Array.from(scroll.querySelectorAll<HTMLElement>(ROW))
  const row = findVirtualizedDomScrollAnchor({
    getItemElementKey: (item: HTMLElement) => item.dataset.nativeChatRowKey ?? null,
    itemElementSelector: ROW,
    rowIndexByKey: new Map(rows.map((item, index) => [item.dataset.nativeChatRowKey!, index])),
    scrollElement: scroll
  })
  return row ? { ...row, scrollTop: scroll.scrollTop, width: scroll.clientWidth } : null
}

export function useNativeChatResizeAnchor(
  scrollRef: React.RefObject<HTMLDivElement | null>,
  isVisible: boolean,
  isFollowingEnd: () => boolean,
  restoreOffset: (offset: number) => void
): () => void {
  const cancelRef = useRef<(() => void) | null>(null)
  const followsEnd = useEffectEvent(isFollowingEnd)
  const restoreScrollOffset = useEffectEvent(restoreOffset)

  useLayoutEffect(() => {
    const scroll = scrollRef.current
    if (!isVisible || !scroll) {
      return
    }
    let anchor: ReaderAnchor | null = null
    let settled: ReaderAnchor | null = null
    let wasClamped = false
    let attempts = 0
    let frame = 0
    let idle = 0
    const cancel = (): void => {
      cancelAnimationFrame(frame)
      frame = 0
      anchor = null
      wasClamped = false
      attempts = 0
    }
    const rememberWhenIdle = (): void => {
      window.clearTimeout(idle)
      if (scroll.isConnected && !anchor && !followsEnd()) {
        idle = window.setTimeout(() => {
          settled = scroll.isConnected && !followsEnd() ? readReaderAnchor(scroll) : null
        }, ANCHOR_IDLE_MS)
      } else if (!anchor) {
        settled = null
      }
    }
    cancelRef.current = () => {
      cancel()
      settled = null
      rememberWhenIdle()
    }

    const restore = (): void => {
      if (!anchor) {
        return
      }
      if (!scroll.isConnected || followsEnd()) {
        cancel()
        settled = null
        return
      }
      const max = scroll.scrollHeight - scroll.clientHeight
      if (!wasClamped) {
        if (max >= anchor.scrollTop || max - scroll.scrollTop > NATIVE_CHAT_FOLLOW_REARM_PX) {
          cancel()
          rememberWhenIdle()
          return
        }
        wasClamped = true
        return
      }
      if (max < anchor.scrollTop) {
        return
      }
      const row = scroll.querySelector<HTMLElement>(
        `${ROW}[data-native-chat-row-key="${CSS.escape(anchor.key)}"]`
      )
      if (!row) {
        return
      }
      const top =
        scroll.scrollTop + row.getBoundingClientRect().top - scroll.getBoundingClientRect().top
      const target = top + anchor.offset
      if (target > max || anchor.offset >= row.offsetHeight) {
        return
      }
      if (Math.abs(target - scroll.scrollTop) < 1 || attempts === 3) {
        cancel()
        rememberWhenIdle()
        return
      }
      attempts = attempts + 1
      restoreScrollOffset(target)
      schedule()
    }

    function schedule(): void {
      cancelAnimationFrame(frame)
      // Let the virtualizer measure the new viewport before comparing the saved position.
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          frame = 0
          restore()
        })
      })
    }

    const record = (): void => {
      if (!scroll.isConnected) {
        return
      }
      const beforeResize = settled && settled.width !== scroll.clientWidth ? settled : null
      if (anchor) {
        schedule()
      } else if (
        !followsEnd() &&
        (beforeResize ||
          scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop >
            NATIVE_CHAT_FOLLOW_REARM_PX)
      ) {
        // The native window resize has already rewrapped the old side-by-side layout.
        anchor = beforeResize ?? readReaderAnchor(scroll)
        if (anchor) {
          window.clearTimeout(idle)
          schedule()
        }
      }
    }
    const resize = new ResizeObserver(() => {
      if (!scroll.isConnected || isSidebarAnimationInFlight()) {
        return
      }
      if (anchor) {
        schedule()
      } else {
        rememberWhenIdle()
      }
    })
    resize.observe(scroll)
    const column = scroll.querySelector('[data-native-chat-transcript-column]')
    if (column) {
      resize.observe(column)
    }
    const unsubscribeSettled = onSidebarAnimationSettled(() => {
      if (scroll.isConnected) {
        rememberWhenIdle()
      }
    })
    scroll.addEventListener('scroll', rememberWhenIdle, { passive: true })
    scroll.addEventListener(VIRTUALIZED_SCROLL_ANCHOR_RECORD_EVENT, record)
    return () => {
      unsubscribeSettled()
      resize.disconnect()
      scroll.removeEventListener('scroll', rememberWhenIdle)
      scroll.removeEventListener(VIRTUALIZED_SCROLL_ANCHOR_RECORD_EVENT, record)
      window.clearTimeout(idle)
      cancel()
      cancelRef.current = null
    }
  }, [isVisible, scrollRef])
  return useCallback(() => cancelRef.current?.(), [])
}
