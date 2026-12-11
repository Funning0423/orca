import type { ChatColumnMeasurement } from './sidebar-chat-flight-source'

export type SidebarChatEndpoint = { panel: HTMLElement; width: number }
export type SidebarChatReflow = { update: () => void; clear: () => void }

const prose = '.native-chat-markdown :is(p, li, h1, h2, h3, h4, h5, h6, pre, table)'
const blockSize = '--sidebar-chat-block-size'

function measureProse({ column, scroller }: ChatColumnMeasurement) {
  const viewport = scroller.getBoundingClientRect()
  const blocks = Array.from(column.querySelectorAll<HTMLElement>(prose)).filter(
    (element) => !element.querySelector('p, li, pre, table')
  )
  return {
    viewportWidth: viewport.width,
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
  const savedTimes = Array.from(marginTracks, (animation) => ({
    animation,
    time: animation.currentTime
  }))
  const originalWidth = panel.style.width
  // The width probe is restored synchronously, before any frame can paint.
  panel.setAttribute('data-sidebar-chat-probe', '')
  for (const { animation } of savedTimes) {
    animation.currentTime = Number(animation.effect?.getTiming().duration) - 0.001
  }
  panel.style.width = `${width}px`
  for (const { measurement, viewportWidth, blocks } of starts) {
    const { column, scroller } = measurement
    const widthDelta = scroller.getBoundingClientRect().width - viewportWidth
    if (Math.abs(widthDelta) < 1) {
      continue
    }
    const tracks = blocks.flatMap(({ element, height }) => {
      const delta = element.getBoundingClientRect().height - height
      return Math.abs(delta) > 0.5 ? [{ element, height, delta }] : []
    })
    if (!tracks.length) {
      continue
    }
    let previous = -1
    result.set(column, {
      update: () => {
        const progress = Math.min(
          1,
          Math.max(0, (scroller.getBoundingClientRect().width - viewportWidth) / widthDelta)
        )
        if (progress === previous) {
          return
        }
        for (const { element, height, delta } of tracks) {
          element.style.setProperty(blockSize, `${height + delta * progress}px`)
          if (previous === -1) {
            element.setAttribute('data-sidebar-chat-reflow-block', '')
          }
        }
        previous = progress
      },
      clear: () => {
        for (const { element } of tracks) {
          element.style.removeProperty(blockSize)
          element.removeAttribute('data-sidebar-chat-reflow-block')
        }
      }
    })
  }
  panel.style.width = originalWidth
  for (const { animation, time } of savedTimes) {
    animation.currentTime = time
  }
  panel.getBoundingClientRect()
  panel.removeAttribute('data-sidebar-chat-probe')
  return result
}
