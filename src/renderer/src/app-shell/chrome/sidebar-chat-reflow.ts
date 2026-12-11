import type { ChatColumnMeasurement } from './sidebar-chat-flight-source'

export type SidebarChatEndpoint = { panel: HTMLElement; width: number }
export type SidebarChatReflow = { update: () => void; clear: () => void }

const prose = '.native-chat-markdown :is(p, li, h1, h2, h3, h4, h5, h6, pre, table)'
const blockSize = '--sidebar-chat-block-size'
const anchorWidth = '--sidebar-chat-anchor-width'

function measureProse({ column, scroller, anchoredBlock }: ChatColumnMeasurement) {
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
    readingWidth: anchoredBlock?.getBoundingClientRect().width,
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
  for (const { measurement, viewportWidth, readingWidth, blocks } of starts) {
    const { anchoredBlock, column, scroller } = measurement
    const widthDelta =
      (predicted?.viewportWidth ?? scroller.getBoundingClientRect().width) - viewportWidth
    if (Math.abs(widthDelta) < 1) {
      continue
    }
    const tracks = blocks.flatMap(({ element, height }) => {
      const delta = element.getBoundingClientRect().height - height
      return Math.abs(delta) > 0.5 ? [{ element, height, delta }] : []
    })
    const endReadingWidth = anchoredBlock?.getBoundingClientRect().width
    const stableReadingWidth =
      readingWidth && endReadingWidth && Math.abs(readingWidth - endReadingWidth) > 0.5
        ? Math.min(readingWidth, endReadingWidth)
        : undefined
    if (!tracks.length && !stableReadingWidth) {
      continue
    }
    let previous = -1
    result.set(column, {
      update: () => {
        // Keep a single set of line breaks in the reading block until the pane arrives.
        if (previous === -1 && stableReadingWidth) {
          anchoredBlock?.style.setProperty(anchorWidth, `${stableReadingWidth}px`)
          anchoredBlock?.setAttribute('data-sidebar-chat-anchor-width', '')
        }
        const progress = Math.min(
          1,
          Math.max(0, (scroller.getBoundingClientRect().width - viewportWidth) / widthDelta)
        )
        if (progress === previous) {
          return
        }
        for (const { element, height, delta } of tracks) {
          // Reserve space ahead of longer wraps, and release it after shorter wraps can fit.
          const sizeProgress = progress + Math.sign(delta) * 0.85 * progress * (1 - progress)
          const bounded = Math.max(0, Math.min(1, sizeProgress))
          element.style.setProperty(blockSize, `${height + delta * bounded}px`)
          if (previous === -1) {
            element.setAttribute('data-sidebar-chat-reflow-block', '')
          }
        }
        previous = progress
      },
      clear: () => {
        if (stableReadingWidth) {
          anchoredBlock?.style.removeProperty(anchorWidth)
          anchoredBlock?.removeAttribute('data-sidebar-chat-anchor-width')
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
