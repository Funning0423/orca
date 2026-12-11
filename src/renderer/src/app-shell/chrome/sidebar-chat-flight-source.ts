import { captureReadingPosition } from './sidebar-chat-reading-position'

export type ChatColumnMeasurement = {
  column: HTMLElement
  scroller: HTMLElement
  restore: () => void
  anchoredBlock?: HTMLElement
}

export function measureVisibleChatColumns(): ChatColumnMeasurement[] {
  const measurements: ChatColumnMeasurement[] = []
  for (const column of document.querySelectorAll<HTMLElement>(
    '[data-native-chat-transcript-column]'
  )) {
    const scroller = column.closest<HTMLElement>('[data-native-chat-scroll]')
    if (!scroller || column.checkVisibility?.({ visibilityProperty: true }) === false) {
      continue
    }
    if (!column.getBoundingClientRect().width) {
      continue
    }
    const viewport = scroller.getBoundingClientRect()
    const guide = viewport.top + Math.min(44, viewport.height / 2)
    const readingRow = Array.from(
      column.querySelectorAll<HTMLElement>('[data-native-chat-row-key]')
    ).find((row) => row.getBoundingClientRect().bottom > guide)
    const restore = captureReadingPosition(scroller, readingRow, guide)
    measurements.push({
      column,
      scroller,
      restore,
      anchoredBlock: restore.anchoredBlock
    })
  }
  return measurements
}
