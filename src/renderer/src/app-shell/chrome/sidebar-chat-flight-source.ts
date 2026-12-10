import { captureReadingPosition } from './sidebar-chat-reading-position'

export function readChatFlightSource(
  column: HTMLElement,
  scroller: HTMLElement,
  element: HTMLElement,
  startWidth: number
) {
  const initialSidebar = element.getBoundingClientRect().width
  const viewport = scroller.getBoundingClientRect()
  const atBottom = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop <= 8
  const items = Array.from(
    column.querySelectorAll<HTMLElement>('[data-chat-bubble-content]'),
    (content) => {
      const bubble = content.parentElement!
      const box = bubble.getBoundingClientRect()
      const inside = content.getBoundingClientRect()
      return {
        content,
        bubble,
        width: box.width,
        height: box.height,
        contentWidth: inside.width,
        bottomInset:
          atBottom && box.top < viewport.top && box.bottom > viewport.top
            ? box.bottom -
              inside.bottom -
              Number.parseFloat(getComputedStyle(bubble).borderBottomWidth)
            : 0,
        visible: box.bottom > viewport.top && box.top < viewport.bottom,
        bottomAligned: atBottom && box.top < viewport.top
      }
    }
  )
  return {
    element,
    initialSidebar,
    startWidth,
    items,
    restore: captureReadingPosition(scroller, column)
  }
}
export type ChatFlightSource = ReturnType<typeof readChatFlightSource>
export type ChatColumnMeasurement = [HTMLElement, number, (() => ChatFlightSource | undefined)?]

export function measureChatColumn(
  column: HTMLElement,
  width: number,
  element: HTMLElement | null
): ChatColumnMeasurement {
  const scroller = column.closest<HTMLElement>('[data-native-chat-scroll]')
  if (!element || !scroller) {
    return [column, width]
  }
  const source = readChatFlightSource(column, scroller, element, width)
  let valid = true
  const changes = new MutationObserver(discard)
  const events = new AbortController()
  changes.observe(column, { subtree: true, childList: true, characterData: true })
  scroller.addEventListener('scroll', discard, { passive: true, signal: events.signal })
  const timeout = window.setTimeout(discard, 80)
  function discard() {
    valid = false
    changes.disconnect()
    events.abort()
    window.clearTimeout(timeout)
  }
  return [
    column,
    width,
    () => {
      const fresh = valid && changes.takeRecords().length === 0
      discard()
      return fresh ? source : undefined
    }
  ]
}
