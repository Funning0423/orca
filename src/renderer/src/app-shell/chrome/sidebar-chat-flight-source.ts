import { captureReadingPosition } from './sidebar-chat-reading-position'

export type ChatColumnMeasurement = {
  column: HTMLElement
  scroller: HTMLElement
  width: number
  outside: HTMLElement[]
  restore: () => void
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
    const width = column.getBoundingClientRect().width
    if (!width) {
      continue
    }
    const viewport = scroller.getBoundingClientRect()
    const guide = viewport.top + Math.min(44, viewport.height / 2)
    let readingRow: HTMLElement | undefined
    const outside: HTMLElement[] = []
    for (const row of column.querySelectorAll<HTMLElement>('[data-native-chat-row-key]')) {
      const box = row.getBoundingClientRect()
      if (!readingRow && box.bottom > guide) {
        readingRow = row
      }
      if (
        box.bottom < viewport.top - viewport.height ||
        box.top > viewport.bottom + viewport.height
      ) {
        outside.push(row)
      }
    }
    measurements.push({
      column,
      scroller,
      width,
      outside,
      restore: captureReadingPosition(scroller, readingRow, guide)
    })
  }
  return measurements
}
