import type { ChatColumnMeasurement } from './sidebar-chat-flight-source'

export const bubbleSelector = '.native-chat-assistant-bubble, .native-chat-user-bubble'
const blockContainerSelector = `${bubbleSelector}, [data-chat-bubble-content], .native-chat-markdown`

type Box = { x: number; y: number; width: number; height: number }
export type Block = {
  element: HTMLElement
  origin: HTMLElement
  start: Box
  end: Box
  inViewport?: boolean
}
type Row = { element: HTMLElement; width: number; height: number; blocks: Block[] }
type PreparedChatGeometry = {
  columns: { column: HTMLElement; rows: Row[] }[]
  ends: Map<HTMLElement, DOMRect>
  shellInsets: Map<HTMLElement, [number, number]>
  contentWidths: Map<HTMLElement, [HTMLElement, number][]>
}

export type ChatEndpointMotion = {
  duration: number
  easing: string
  container: HTMLElement
  targetWidth: number
}

function relativeBox(box: DOMRect, origin: DOMRect): Box {
  return {
    x: box.left - origin.left,
    y: box.top - origin.top,
    width: box.width,
    height: box.height
  }
}

function measureRow(element: HTMLElement, box: DOMRect, viewport: DOMRect): Row {
  const blocks: Block[] = []
  function visit(parent: HTMLElement, origin: HTMLElement, originBox: DOMRect): void {
    for (const child of parent.children) {
      if (!(child instanceof HTMLElement)) {
        continue
      }
      const bubble = child.matches(bubbleSelector)
      const list = child.matches('ul, ol') && parent.classList.contains('native-chat-markdown')
      if (bubble || child.matches('[data-chat-bubble-content]')) {
        const rect = child.getBoundingClientRect()
        const start = relativeBox(rect, originBox)
        blocks.push({ element: child, origin, start, end: start })
        visit(child, child, rect)
      } else if (
        list ||
        child.matches(blockContainerSelector) ||
        child.querySelector(blockContainerSelector)
      ) {
        visit(child, origin, originBox)
      } else {
        const rect = child.getBoundingClientRect()
        const start = relativeBox(rect, originBox)
        if (start.width && start.height) {
          const inViewport = rect.bottom > viewport.top && rect.top < viewport.bottom
          blocks.push({ element: child, origin, start, end: start, inViewport })
        }
      }
    }
  }
  visit(element, element, box)
  return { element, width: box.width, height: box.height, blocks }
}

export function px(value: number): string {
  return `${value}px`
}

function singlePaneWidth(
  measurement: ChatColumnMeasurement,
  container: HTMLElement,
  targetWidth: number,
  marginTracks: ReadonlyMap<CSSTransition, CSSNumberish | null>
): number | undefined {
  const { column, scroller, width } = measurement
  const page = column
    .closest('[data-workspace-shell-content]')
    ?.querySelector('[data-app-page-column]')
  const viewport = scroller.getBoundingClientRect().width
  if (
    !column.parentElement?.classList.contains('native-chat-transcript-inset') ||
    !page ||
    page.getBoundingClientRect().width - viewport > 32 ||
    getComputedStyle(column).maxWidth !== '100%'
  ) {
    return undefined
  }
  let delta = container.getBoundingClientRect().width - targetWidth
  for (const animation of marginTracks.keys()) {
    const effect = animation.effect
    if (!(effect instanceof KeyframeEffect)) {
      continue
    }
    const property = animation.transitionProperty.replace(/-([a-z])/g, (_, letter: string) =>
      letter.toUpperCase()
    )
    const last = effect.getKeyframes().at(-1)?.[property]
    if (typeof last === 'string' && effect.target instanceof HTMLElement) {
      delta +=
        Number.parseFloat(
          getComputedStyle(effect.target).getPropertyValue(animation.transitionProperty)
        ) - Number.parseFloat(last)
    }
  }
  // Below the transcript inset's cap, or in splits, measure the real pane instead.
  const insetCap = 1.75 * Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
  if (viewport >= insetCap / 0.05 && viewport + delta >= insetCap / 0.05) {
    return width + delta
  }
  return undefined
}

export function measureChatEndpoints(
  measurements: readonly ChatColumnMeasurement[],
  motion: ChatEndpointMotion
): PreparedChatGeometry | undefined {
  if (!measurements.some(({ visible }) => visible.length) || !motion.container.isConnected) {
    return undefined
  }

  const columns = measurements.map(({ column, scroller, visible }) => {
    const viewport = scroller.getBoundingClientRect()
    return { column, rows: visible.map(({ element, box }) => measureRow(element, box, viewport)) }
  })
  const { container } = motion
  const width = container.style.width
  const marginTracks = new Map<CSSTransition, CSSNumberish | null>()
  if (container.hasAttribute('data-right-sidebar-container')) {
    const tabBodies = Array.from(document.querySelectorAll<HTMLElement>('[data-tab-group-body-id]'))
    for (const { column } of columns) {
      const anchor = column.closest<HTMLElement>('[data-retained-pane-host]')?.style.positionAnchor
      const body = anchor
        ? tabBodies.find((candidate) => candidate.style.anchorName === anchor)
        : column.closest('[data-tab-group-body-id]')
      for (const animation of body?.getAnimations() ?? []) {
        if (
          animation instanceof CSSTransition &&
          animation.transitionProperty.startsWith('margin-') &&
          !marginTracks.has(animation)
        ) {
          marginTracks.set(animation, animation.currentTime)
        }
      }
    }
  }
  const predicted =
    measurements.length === 1
      ? singlePaneWidth(measurements[0], container, motion.targetWidth, marginTracks)
      : undefined
  if (predicted !== undefined) {
    for (const row of columns[0].rows) {
      row.element.setAttribute('data-chat-endpoint-row', '')
      row.element.style.setProperty('--chat-endpoint-row-width', px(predicted))
    }
  } else {
    for (const animation of marginTracks.keys()) {
      animation.currentTime = Number(animation.effect?.getTiming().duration) - 0.001
    }
    container.setAttribute('data-chat-endpoint-probe', '')
    container.style.width = px(motion.targetWidth)
  }
  const ends = new Map<HTMLElement, DOMRect>()
  const shellInsets = new Map<HTMLElement, [number, number]>()
  const contentWidths = new Map<HTMLElement, [HTMLElement, number][]>()
  for (const { rows } of columns) {
    for (const row of rows) {
      const end = row.element.getBoundingClientRect()
      ends.set(row.element, end)
      const origins = new Map<HTMLElement, DOMRect>([[row.element, end]])
      for (const block of row.blocks) {
        const box = block.element.getBoundingClientRect()
        if (block.element.matches(bubbleSelector)) {
          shellInsets.set(block.element, [block.element.clientLeft, block.element.clientTop])
        } else if (block.element.hasAttribute('data-chat-bubble-content')) {
          contentWidths.set(
            block.element,
            Array.from(block.element.children)
              .filter((child): child is HTMLElement => child instanceof HTMLElement)
              .map((child) => [child, child.getBoundingClientRect().width])
          )
        }
        origins.set(block.element, box)
        const origin = origins.get(block.origin)
        if (origin) {
          block.end = relativeBox(box, origin)
        }
      }
    }
  }
  if (predicted === undefined) {
    for (const [row, box] of ends) {
      if (box.width) {
        row.setAttribute('data-chat-endpoint-row', '')
        row.style.setProperty('--chat-endpoint-row-width', px(box.width))
      }
    }
    container.style.width = width
    for (const [animation, time] of marginTracks) {
      animation.currentTime = time
    }
    // CSS transitions need to observe the restored width before the actual toggle.
    if (container.hasAttribute('data-right-sidebar-container')) {
      container.getBoundingClientRect()
    }
    container.removeAttribute('data-chat-endpoint-probe')
  }
  return { columns, ends, shellInsets, contentWidths }
}
