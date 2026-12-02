import { useCallback, useEffectEvent, useLayoutEffect, useRef } from 'react'
import { findVirtualizedDomScrollAnchor } from '@/lib/list-interaction/virtualized-scrolling/virtualized-scroll-anchor-recording'
import { VIRTUALIZED_SCROLL_ANCHOR_RECORD_EVENT } from '@/lib/list-interaction/virtualized-scrolling/useVirtualizedScrollAnchor'
import {
  nativeChatRowDrawnAbove,
  type NativeChatAlignEdge
} from '../virtualization/use-native-chat-viewport-align'
import { NATIVE_CHAT_FOLLOW_REARM_PX } from './native-chat-autoscroll'

const ROW = '[data-native-chat-row-key][data-index]'

export function useNativeChatResizeAnchor(
  scrollRef: React.RefObject<HTMLDivElement | null>,
  isVisible: boolean,
  isFollowingEnd: () => boolean,
  align: (row: HTMLElement, edge: NativeChatAlignEdge, inset: number) => void
): () => void {
  const cancelRef = useRef<(() => void) | null>(null)
  const followsEnd = useEffectEvent(isFollowingEnd)
  const alignRow = useEffectEvent(align)

  useLayoutEffect(() => {
    const scroll = scrollRef.current
    if (!isVisible || !scroll) {
      return
    }
    let anchor: { key: string; offset: number; scrollTop: number } | null = null
    let wasClamped = false
    let frame = 0
    let resize: ResizeObserver | null = null
    const cancel = (): void => {
      cancelAnimationFrame(frame)
      frame = 0
      resize?.disconnect()
      resize = null
      anchor = null
      wasClamped = false
    }
    cancelRef.current = cancel

    const restore = (): void => {
      if (!anchor) {
        return
      }
      if (followsEnd()) {
        cancel()
        return
      }
      const max = scroll.scrollHeight - scroll.clientHeight
      if (!wasClamped) {
        if (max >= anchor.scrollTop || max - scroll.scrollTop > NATIVE_CHAT_FOLLOW_REARM_PX) {
          cancel()
          return
        }
        wasClamped = true
        resize = new ResizeObserver(schedule)
        resize.observe(scroll)
        const column = scroll.querySelector('[data-native-chat-transcript-column]')
        if (column) {
          resize.observe(column)
        }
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
      const inset = anchor.offset + nativeChatRowDrawnAbove(row)
      const top =
        scroll.scrollTop + row.getBoundingClientRect().top - scroll.getBoundingClientRect().top
      if (top + anchor.offset <= max && anchor.offset < row.offsetHeight) {
        cancel()
        alignRow(row, 'start', inset)
      }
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
      if (anchor) {
        schedule()
      } else if (
        !followsEnd() &&
        scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop > NATIVE_CHAT_FOLLOW_REARM_PX
      ) {
        const rows = Array.from(scroll.querySelectorAll<HTMLElement>(ROW))
        const visibleRow = findVirtualizedDomScrollAnchor({
          getItemElementKey: (row: HTMLElement) => row.dataset.nativeChatRowKey ?? null,
          itemElementSelector: ROW,
          rowIndexByKey: new Map(rows.map((row, index) => [row.dataset.nativeChatRowKey!, index])),
          scrollElement: scroll
        })
        if (visibleRow) {
          anchor = { ...visibleRow, scrollTop: scroll.scrollTop }
          schedule()
        }
      }
    }
    scroll.addEventListener(VIRTUALIZED_SCROLL_ANCHOR_RECORD_EVENT, record)
    return () => {
      scroll.removeEventListener(VIRTUALIZED_SCROLL_ANCHOR_RECORD_EVENT, record)
      cancel()
      cancelRef.current = null
    }
  }, [isVisible, scrollRef])
  return useCallback(() => cancelRef.current?.(), [])
}
