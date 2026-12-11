import { trackFollowingChatBlocks } from './sidebar-chat-following-motion'
import type { ChatColumnMeasurement } from './sidebar-chat-flight-source'
import {
  blockSize,
  createReadingReservation,
  extentReservation,
  isHoldingExtent,
  measureReadingExtent,
  probePositions,
  releaseExtent
} from './sidebar-chat-reading-reservation'

export type SidebarChatEndpoint = { panel: HTMLElement; width: number }
export type SidebarChatReflow = {
  update: (settling?: boolean) => void
  following: ReturnType<typeof trackFollowingChatBlocks>
  sample: () => boolean
  clear: () => void
}

const prose = '.native-chat-markdown :is(p, li, h1, h2, h3, h4, h5, h6, pre, table)'
const rowSelector = '[data-native-chat-row-key]'
function measureProse({ column, scroller, anchor }: ChatColumnMeasurement) {
  const viewport = scroller.getBoundingClientRect()
  const rows = Array.from(column.querySelectorAll<HTMLElement>(rowSelector)).filter((row) => {
    const rect = row.getBoundingClientRect()
    return rect.bottom >= viewport.top - 160 && rect.top <= viewport.bottom + 160
  })
  const blocks = rows
    .flatMap((row) => Array.from(row.querySelectorAll<HTMLElement>(prose)))
    .filter((element) => !element.querySelector('p, li, pre, table'))
  const row = anchor?.block.closest<HTMLElement>(rowSelector)
  const readingRow = row && anchor ? { block: row, range: anchor.range } : undefined
  return {
    following: trackFollowingChatBlocks(anchor, scroller, column),
    viewportWidth: viewport.width,
    columnWidth: column.getBoundingClientRect().width,
    readingExtent: anchor && measureReadingExtent(anchor),
    readingRow,
    rowExtent: readingRow && measureReadingExtent(readingRow),
    blocks: blocks.flatMap((element) => {
      const rect = element.getBoundingClientRect()
      return rect.height && rect.bottom >= viewport.top - 160 && rect.top <= viewport.bottom + 160
        ? [{ element, height: rect.height }]
        : []
    })
  }
}

function getBodyMarginTransitions(column: HTMLElement): CSSTransition[] {
  const host = column.closest<HTMLElement>('[data-retained-pane-host]')
  const anchor = host?.style.positionAnchor
  const body = anchor
    ? Array.from(document.querySelectorAll<HTMLElement>('[data-tab-group-body-id]')).find(
        (candidate) => candidate.style.anchorName === anchor
      )
    : column.closest('[data-tab-group-body-id]')
  return (body?.getAnimations() ?? []).filter(
    (animation): animation is CSSTransition =>
      animation instanceof CSSTransition && animation.transitionProperty.startsWith('margin-')
  )
}

function predictSinglePaneWidth(
  column: HTMLElement,
  viewportWidth: number,
  panel: HTMLElement,
  targetWidth: number,
  marginTracks: ReadonlySet<CSSTransition>
): { viewportWidth: number; columnWidth: number } | undefined {
  const page = column
    .closest('[data-workspace-shell-content]')
    ?.querySelector('[data-app-page-column]')
  const inset = column.parentElement
  const maxWidth = getComputedStyle(column).maxWidth
  if (
    !page ||
    page.getBoundingClientRect().width - viewportWidth > 32 ||
    !inset?.classList.contains('native-chat-transcript-inset') ||
    (maxWidth !== '100%' && !maxWidth.endsWith('px'))
  ) {
    return undefined
  }
  let delta = panel.getBoundingClientRect().width - targetWidth
  for (const track of marginTracks) {
    const effect = track.effect
    if (!(effect instanceof KeyframeEffect) || !(effect.target instanceof HTMLElement)) {
      continue
    }
    if (track.transitionProperty !== 'margin-left' && track.transitionProperty !== 'margin-right') {
      continue
    }
    const prop = track.transitionProperty === 'margin-left' ? 'marginLeft' : 'marginRight'
    const end = effect.getKeyframes().at(-1)?.[prop]
    if (typeof end === 'string') {
      const change =
        Number.parseFloat(getComputedStyle(effect.target)[prop]) - Number.parseFloat(end)
      if (Number.isFinite(change)) {
        delta += change
      }
    }
  }
  // Below this cap the inset depends on the new pane width, so measure the actual layout.
  const insetCap = 1.75 * Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
  if (Math.min(viewportWidth + delta, viewportWidth) < insetCap / 0.05) {
    return undefined
  }
  const style = getComputedStyle(inset)
  const padding = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight)
  const columnWidth = inset.getBoundingClientRect().width - padding + delta
  return {
    viewportWidth: viewportWidth + delta,
    columnWidth: Math.min(columnWidth, maxWidth === '100%' ? Infinity : Number.parseFloat(maxWidth))
  }
}

export function prepareSidebarChatReflow(
  measurements: readonly ChatColumnMeasurement[],
  { panel, width }: SidebarChatEndpoint
): Map<HTMLElement, SidebarChatReflow> {
  const result = new Map<HTMLElement, SidebarChatReflow>()
  const starts = measurements.map((measurement) => ({ measurement, ...measureProse(measurement) }))
  if (!starts.some(({ blocks }) => blocks.length)) {
    return result
  }
  const marginTracks = panel.hasAttribute('data-right-sidebar-container')
    ? new Set(measurements.flatMap(({ column }) => getBodyMarginTransitions(column)))
    : new Set<CSSTransition>()
  const predicted =
    starts.length === 1
      ? predictSinglePaneWidth(
          starts[0].measurement.column,
          starts[0].viewportWidth,
          panel,
          width,
          marginTracks
        )
      : undefined
  const localColumn = predicted ? measurements[0].column : undefined
  const previousColumnWidth = localColumn?.style.width ?? ''
  const previousMaxWidth = localColumn?.style.maxWidth ?? ''
  const intermediateReading: ReturnType<typeof measureReadingExtent>[] = []
  const intermediateRow: ReturnType<typeof measureReadingExtent>[] = []
  const savedTimes = Array.from(predicted ? [] : marginTracks, (animation) => ({
    animation,
    time: animation.currentTime
  }))
  const originalWidth = panel.style.width
  const probeReading = (startWidth: number, endWidth: number): void => {
    if (starts.length !== 1 || Math.abs(endWidth - startWidth) <= 48) {
      return
    }
    const { measurement, readingRow } = starts[0]
    const { anchor, column } = measurement
    if (!anchor) {
      return
    }
    const oldWidth = column.style.width
    const oldMaxWidth = column.style.maxWidth
    column.style.maxWidth = 'none'
    for (const position of probePositions) {
      column.style.width = `${startWidth + (endWidth - startWidth) * position}px`
      starts[0].following?.measureAt(position)
      intermediateReading.push(measureReadingExtent(anchor))
      intermediateRow.push(readingRow && measureReadingExtent(readingRow))
    }
    column.style.width = oldWidth
    column.style.maxWidth = oldMaxWidth
  }
  // The width probe is restored synchronously, before any frame can paint.
  if (localColumn && predicted) {
    probeReading(starts[0].columnWidth, predicted.columnWidth)
    localColumn.style.maxWidth = 'none'
    localColumn.style.width = `${predicted.columnWidth}px`
  } else {
    panel.setAttribute('data-sidebar-chat-probe', '')
    for (const { animation } of savedTimes) {
      animation.currentTime = Number(animation.effect?.getTiming().duration) - 0.001
    }
    panel.style.width = `${width}px`
    if (starts.length === 1 && starts[0].measurement.anchor) {
      const { columnWidth, measurement } = starts[0]
      probeReading(columnWidth, measurement.column.getBoundingClientRect().width)
    }
  }
  for (const {
    measurement,
    viewportWidth,
    readingExtent,
    readingRow,
    rowExtent,
    following,
    blocks
  } of starts) {
    const { anchor, column, scroller } = measurement
    const widthDelta =
      (predicted?.viewportWidth ?? scroller.getBoundingClientRect().width) - viewportWidth
    if (Math.abs(widthDelta) < 1) {
      continue
    }
    const readingTrack =
      anchor &&
      readingExtent &&
      createReadingReservation(
        anchor,
        readingExtent,
        readingRow,
        rowExtent,
        intermediateReading,
        intermediateRow
      )
    const tracks = blocks
      .filter(({ element }) => !readingTrack?.owns(element))
      .flatMap(({ element, height }) => {
        const delta = element.getBoundingClientRect().height - height
        return Math.abs(delta) > 0.5
          ? [
              {
                element,
                size: extentReservation(height, height + delta, []),
                floor: { painted: height, target: 0, reserved: 0 }
              }
            ]
          : []
      })
    if (!tracks.length && !readingTrack) {
      continue
    }
    following?.measureAt(1)
    let previous = -1
    let lastUpdate = performance.now()
    result.set(column, {
      following,
      update: (settling) => {
        const progress = Math.min(
          1,
          Math.max(0, (scroller.getBoundingClientRect().width - viewportWidth) / widthDelta)
        )
        if (!settling && progress === previous) {
          return
        }
        const now = performance.now()
        const release = Math.min(32, now - lastUpdate) * 0.16
        lastUpdate = now
        readingTrack?.update(progress, release)
        for (const { element, size, floor } of tracks) {
          element.style.setProperty(blockSize, `${releaseExtent(floor, size(progress), release)}px`)
          if (previous === -1) {
            element.setAttribute('data-sidebar-chat-reflow-block', '')
          }
        }
        previous = progress
      },
      sample: () => {
        let holding = readingTrack?.sample() ?? false
        for (const { element, floor } of tracks) {
          if (
            element.isConnected &&
            isHoldingExtent(floor, element.getBoundingClientRect().height)
          ) {
            holding = true
          }
        }
        return holding
      },
      clear: () => {
        readingTrack?.clear()
        for (const { element } of tracks) {
          element.style.removeProperty(blockSize)
          element.removeAttribute('data-sidebar-chat-reflow-block')
        }
      }
    })
  }
  if (localColumn) {
    localColumn.style.width = previousColumnWidth
    localColumn.style.maxWidth = previousMaxWidth
  } else {
    panel.style.width = originalWidth
    for (const { animation, time } of savedTimes) {
      animation.currentTime = time
    }
    panel.getBoundingClientRect()
    panel.removeAttribute('data-sidebar-chat-probe')
  }
  return result
}
