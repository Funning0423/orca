import {
  captureReadingPosition,
  readingBlockSelector,
  type ReadingAnchor
} from './sidebar-chat-reading-position'

const chatRowSelector = '[data-native-chat-row-key]'

function findVisibleReadingBlock(column: HTMLElement, viewport: DOMRect, guide: number) {
  for (const across of [0.5, 0.25, 0.75]) {
    const point = document.elementFromPoint(viewport.left + viewport.width * across, guide)
    const block = point?.closest<HTMLElement>(readingBlockSelector)
    if (block && column.contains(block) && block.closest(chatRowSelector)) {
      return block
    }
  }
  return undefined
}

export type ChatColumnMeasurement = {
  column: HTMLElement
  scroller: HTMLElement
  restore: ReturnType<typeof captureReadingPosition>
  anchor?: ReadingAnchor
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
    const visibleBlock = findVisibleReadingBlock(column, viewport, guide)
    let readingRow = visibleBlock?.closest<HTMLElement>(chatRowSelector) ?? undefined
    let nextDistance = Infinity
    for (const row of readingRow ? [] : column.querySelectorAll<HTMLElement>(chatRowSelector)) {
      const bounds = row.getBoundingClientRect()
      if (bounds.bottom <= guide) {
        continue
      }
      const distance = Math.max(0, bounds.top - guide)
      if (distance < nextDistance) {
        readingRow = row
        nextDistance = distance
      }
      if (distance === 0) {
        break
      }
    }
    const restore = captureReadingPosition(scroller, readingRow, guide, visibleBlock)
    measurements.push({
      column,
      scroller,
      restore,
      anchor: restore.anchor
    })
  }
  return measurements
}
