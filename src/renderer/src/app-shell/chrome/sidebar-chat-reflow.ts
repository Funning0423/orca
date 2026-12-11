import type { ChatColumnMeasurement } from './sidebar-chat-flight-source'
import type { ReadingAnchor } from './sidebar-chat-reading-position'

export type SidebarChatEndpoint = { panel: HTMLElement; width: number }
export type SidebarChatReflow = { update: () => void; clear: () => void }

const prose = '.native-chat-markdown :is(p, li, h1, h2, h3, h4, h5, h6, pre, table)'
const blockSize = '--sidebar-chat-block-size'
const readingPadding = '--sidebar-chat-reading-padding'

function measureReadingExtent({ block, range }: ReadingAnchor) {
  const line = range.getClientRects()[0]
  if (!line) {
    return undefined
  }
  const rect = block.getBoundingClientRect()
  return { before: line.top - rect.top, after: rect.bottom - line.top }
}

function reserveExtent(start: number, end: number, progress: number): number {
  const delta = end - start
  // Reserve space ahead of longer wraps, and release it after shorter wraps can fit.
  const lead = progress + Math.sign(delta) * 0.85 * progress * (1 - progress)
  return start + delta * lead
}

function measureProse({ column, scroller, anchor }: ChatColumnMeasurement) {
  const viewport = scroller.getBoundingClientRect()
  const rows = Array.from(
    column.querySelectorAll<HTMLElement>('[data-native-chat-row-key]')
  ).filter((row) => {
    const rect = row.getBoundingClientRect()
    return rect.bottom >= viewport.top - 160 && rect.top <= viewport.bottom + 160
  })
  const blocks = rows
    .flatMap((row) => Array.from(row.querySelectorAll<HTMLElement>(prose)))
    .filter((element) => !element.querySelector('p, li, pre, table'))
  return {
    viewportWidth: viewport.width,
    readingExtent: anchor && measureReadingExtent(anchor),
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
  const savedTimes = Array.from(predicted ? [] : marginTracks, (animation) => ({
    animation,
    time: animation.currentTime
  }))
  const originalWidth = panel.style.width
  // The width probe is restored synchronously, before any frame can paint.
  if (localColumn && predicted) {
    localColumn.style.maxWidth = 'none'
    localColumn.style.width = `${predicted.columnWidth}px`
  } else {
    panel.setAttribute('data-sidebar-chat-probe', '')
    for (const { animation } of savedTimes) {
      animation.currentTime = Number(animation.effect?.getTiming().duration) - 0.001
    }
    panel.style.width = `${width}px`
  }
  for (const { measurement, viewportWidth, readingExtent, blocks } of starts) {
    const { anchor, column, scroller } = measurement
    const widthDelta =
      (predicted?.viewportWidth ?? scroller.getBoundingClientRect().width) - viewportWidth
    if (Math.abs(widthDelta) < 1) {
      continue
    }
    const endExtent = anchor && measureReadingExtent(anchor)
    const readingTrack = anchor &&
      readingExtent &&
      endExtent && {
        ...anchor,
        start: readingExtent,
        end: endExtent,
        padding: Number.parseFloat(getComputedStyle(anchor.block).paddingBlockStart) || 0
      }
    const tracks = blocks
      .filter(({ element }) => element !== readingTrack?.block)
      .flatMap(({ element, height }) => {
        const delta = element.getBoundingClientRect().height - height
        return Math.abs(delta) > 0.5 ? [{ element, height, delta }] : []
      })
    if (!tracks.length && !readingTrack) {
      continue
    }
    let previous = -1
    let extraPadding = 0
    result.set(column, {
      update: () => {
        const progress = Math.min(
          1,
          Math.max(0, (scroller.getBoundingClientRect().width - viewportWidth) / widthDelta)
        )
        if (progress === previous) {
          return
        }
        if (readingTrack) {
          const current = measureReadingExtent(readingTrack)
          if (current) {
            const { block, start, end, padding } = readingTrack
            const before = current.before - extraPadding
            extraPadding = Math.max(0, reserveExtent(start.before, end.before, progress) - before)
            const after = reserveExtent(start.after, end.after, progress)
            block.style.setProperty(readingPadding, `${padding + extraPadding}px`)
            block.style.setProperty(blockSize, `${before + extraPadding + after}px`)
            if (previous === -1) {
              block.setAttribute('data-sidebar-chat-reading-block', '')
              block.setAttribute('data-sidebar-chat-reflow-block', '')
            }
          }
        }
        for (const { element, height, delta } of tracks) {
          element.style.setProperty(
            blockSize,
            `${reserveExtent(height, height + delta, progress)}px`
          )
          if (previous === -1) {
            element.setAttribute('data-sidebar-chat-reflow-block', '')
          }
        }
        previous = progress
      },
      clear: () => {
        if (readingTrack) {
          const { block } = readingTrack
          block.style.removeProperty(readingPadding)
          block.style.removeProperty(blockSize)
          block.removeAttribute('data-sidebar-chat-reading-block')
          block.removeAttribute('data-sidebar-chat-reflow-block')
        }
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
