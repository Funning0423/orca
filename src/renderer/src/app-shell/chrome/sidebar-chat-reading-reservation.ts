import type { ReadingAnchor } from './sidebar-chat-reading-position'

export const blockSize = '--sidebar-chat-block-size'
const readingPadding = '--sidebar-chat-reading-padding'

export function measureReadingExtent({ block, range }: ReadingAnchor) {
  const line = range.getClientRects()[0]
  if (!line) {
    return undefined
  }
  const rect = block.getBoundingClientRect()
  return { before: line.top - rect.top, after: rect.bottom - line.top, width: rect.width }
}

function reserveExtent(start: number, end: number, progress: number): number {
  const delta = end - start
  // Reserve space ahead of longer wraps, and release it after shorter wraps can fit.
  const lead = progress + Math.sign(delta) * 0.85 * progress * (1 - progress)
  return start + delta * lead
}

export const probePositions = [0.14, 0.25, 0.42, 0.62, 0.81] as const

export function extentReservation(start: number, end: number, intermediate: readonly number[]) {
  const minimumSlope = Math.max(Math.abs(end - start), 1)
  const leading = Math.max(
    minimumSlope,
    ...intermediate.map((value, index) => (value - start) / probePositions[index])
  )
  const trailing = Math.max(
    minimumSlope,
    ...intermediate.map((value, index) => (value - end) / (1 - probePositions[index]))
  )
  return (progress: number): number =>
    Math.max(
      reserveExtent(start, end, progress),
      ...intermediate.map((value, index) => {
        const offset = progress - probePositions[index]
        return value - (offset < 0 ? leading : trailing) * Math.abs(offset)
      })
    )
}

type ExtentFloor = { painted: number; target: number; reserved: number }

export function releaseExtent(floor: ExtentFloor, target: number, pixels: number): number {
  floor.target = target
  floor.reserved = Math.max(target, floor.painted - pixels)
  return floor.reserved
}

export function isHoldingExtent(floor: ExtentFloor, extent: number): boolean {
  floor.painted = extent
  return floor.reserved - floor.target >= 0.5 && extent <= floor.reserved + 0.5
}

type ReadingExtent = NonNullable<ReturnType<typeof measureReadingExtent>>

function stageReadingWidth(block: HTMLElement, start: number, end: number): void {
  const distance = Math.abs(end - start)
  if (distance < 260 || !block.matches('.native-chat-markdown > p')) {
    return
  }
  // Keep the edge intervals fluid so the first and last frames use genuine wrapping.
  const edge = 16
  const low = Math.min(start, end) + edge
  const high = Math.max(start, end) - edge
  const intervals = Math.ceil((high - low) / 72)
  block.style.setProperty('--sidebar-chat-wrap-low', `${low}px`)
  block.style.setProperty('--sidebar-chat-wrap-high', `${high}px`)
  block.style.setProperty('--sidebar-chat-wrap-step', `${(high - low) / intervals}px`)
  block.setAttribute('data-sidebar-chat-wrap-steps', '')
}

function clearReadingWidth(block: HTMLElement): void {
  block.removeAttribute('data-sidebar-chat-wrap-steps')
  block.style.removeProperty('--sidebar-chat-wrap-low')
  block.style.removeProperty('--sidebar-chat-wrap-high')
  block.style.removeProperty('--sidebar-chat-wrap-step')
}

export function createReadingReservation(
  anchor: ReadingAnchor,
  start: ReadingExtent,
  readingRow: ReadingAnchor | undefined,
  rowStart: ReadingExtent | undefined,
  intermediateReading: readonly (ReadingExtent | undefined)[],
  intermediateRow: readonly (ReadingExtent | undefined)[]
) {
  const end = measureReadingExtent(anchor)
  if (!end) {
    return undefined
  }
  const rowEnd = readingRow && measureReadingExtent(readingRow)
  const rowTrack = readingRow &&
    rowStart &&
    rowEnd && {
      ...readingRow,
      reserve: extentReservation(
        rowStart.after,
        rowEnd.after,
        intermediateRow.map((sample) => sample?.after ?? rowStart.after)
      ),
      floor: { painted: rowStart.after, target: 0, reserved: 0 }
    }
  const { block } = anchor
  const padding = Number.parseFloat(getComputedStyle(block).paddingBlockStart) || 0
  const floor: ExtentFloor = { painted: start.after, target: 0, reserved: 0 }
  const reserveBefore = extentReservation(
    start.before,
    end.before,
    intermediateReading.map((sample) => sample?.before ?? start.before)
  )
  const reserveAfter = extentReservation(
    start.after,
    end.after,
    intermediateReading.map((sample) => sample?.after ?? start.after)
  )
  let installed = false
  let extraPadding = 0
  return {
    owns: (element: HTMLElement): boolean =>
      element === block || !!rowTrack?.block.contains(element),
    update: (progress: number, release: number): void => {
      if (!installed) {
        stageReadingWidth(block, start.width, end.width)
        block.setAttribute('data-sidebar-chat-reading-block', '')
        block.setAttribute('data-sidebar-chat-reflow-block', '')
        rowTrack?.block.setAttribute('data-sidebar-chat-reflow-block', '')
        installed = true
      }
      const current = measureReadingExtent(anchor)
      const currentRow = rowTrack && measureReadingExtent(rowTrack)
      if (!current) {
        return
      }
      const oldPadding = extraPadding
      const before = current.before - oldPadding
      extraPadding = Math.max(0, reserveBefore(progress) - before)
      const after = releaseExtent(floor, reserveAfter(progress), release)
      block.style.setProperty(readingPadding, `${padding + extraPadding}px`)
      block.style.setProperty(blockSize, `${before + extraPadding + after}px`)
      if (rowTrack && currentRow) {
        // Reserve room for the whole reading row before its following image needs it.
        const anticipated = progress + 0.65 * progress * (1 - progress)
        const rowAfter = releaseExtent(rowTrack.floor, rowTrack.reserve(anticipated), release)
        rowTrack.block.style.setProperty(
          blockSize,
          `${currentRow.before + extraPadding - oldPadding + rowAfter}px`
        )
      }
    },
    sample: (): boolean => {
      const current = measureReadingExtent(anchor)
      const currentRow = rowTrack && measureReadingExtent(rowTrack)
      const holdsParagraph = !!current && isHoldingExtent(floor, current.after)
      const holdsRow =
        !!currentRow && !!rowTrack && isHoldingExtent(rowTrack.floor, currentRow.after)
      return holdsParagraph || holdsRow
    },
    clear: (): void => {
      clearReadingWidth(block)
      block.style.removeProperty(readingPadding)
      block.style.removeProperty(blockSize)
      block.removeAttribute('data-sidebar-chat-reading-block')
      block.removeAttribute('data-sidebar-chat-reflow-block')
      rowTrack?.block.style.removeProperty(blockSize)
      rowTrack?.block.removeAttribute('data-sidebar-chat-reflow-block')
    }
  }
}
