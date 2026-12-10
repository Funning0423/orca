export const CHAT_ROW_SELECTOR = '[data-native-chat-row-key]'
const BOTTOM_TOLERANCE_PX = 8

function findVisibleAnchor(scroller: HTMLElement, column: HTMLElement) {
  const top = scroller.getBoundingClientRect().top
  const guide = top + Math.min(44, scroller.clientHeight / 2)
  for (const row of column.querySelectorAll<HTMLElement>(CHAT_ROW_SELECTOR)) {
    const rect = row.getBoundingClientRect()
    if (rect.height > 0 && rect.bottom > guide && rect.top < top + scroller.clientHeight) {
      const point = Math.max(guide, rect.top)
      return { row, fraction: (point - rect.top) / rect.height, offset: point - top }
    }
  }
  return null
}

export function captureReadingPosition(scroller: HTMLElement, column: HTMLElement): () => void {
  const max = scroller.scrollHeight - scroller.clientHeight
  const atBottom = max > 0 && max - scroller.scrollTop <= BOTTOM_TOLERANCE_PX
  const anchor = atBottom ? null : findVisibleAnchor(scroller, column)
  const bottomOffset = atBottom
    ? column.getBoundingClientRect().bottom - scroller.getBoundingClientRect().bottom
    : 0
  let correction = 0
  const alignFraction = (delta: number) => {
    if (!column.hasAttribute('data-chat-reflow-interior')) {
      if (correction !== 0) {
        column.style.removeProperty('translate')
      }
      correction = 0
      return
    }
    const next = Math.max(-1, Math.min(1, correction - delta))
    if (Math.abs(next - correction) >= 0.001) {
      correction = next
      column.style.translate = Math.abs(correction) < 0.001 ? '' : `0 ${correction}px`
    }
  }
  return () => {
    if (!scroller.isConnected) {
      return
    }
    if (atBottom) {
      const end = scroller.scrollHeight - scroller.clientHeight
      if (end - scroller.scrollTop > 0.5) {
        scroller.scrollTop = end
      }
      alignFraction(
        column.getBoundingClientRect().bottom -
          scroller.getBoundingClientRect().bottom -
          bottomOffset
      )
    } else if (anchor) {
      const rect = anchor.row.getBoundingClientRect()
      const delta =
        rect.top +
        rect.height * anchor.fraction -
        scroller.getBoundingClientRect().top -
        anchor.offset
      if (rect.height > 0 && Math.abs(delta - correction) >= 0.5 / window.devicePixelRatio) {
        scroller.scrollTop += delta - correction
      }
      if (rect.height > 0) {
        alignFraction(
          anchor.row.getBoundingClientRect().top +
            rect.height * anchor.fraction -
            scroller.getBoundingClientRect().top -
            anchor.offset
        )
      }
    }
  }
}
