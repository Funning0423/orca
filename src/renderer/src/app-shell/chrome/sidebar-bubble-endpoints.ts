import { APP_RAIL_WIDTH } from '@/components/app-rail/app-rail-layout'

export type SidebarDestination = { element: HTMLElement; width: number }

type Bubble = { content: HTMLElement; bubble: HTMLElement }

function measureEndpoints(
  column: HTMLElement,
  destination: SidebarDestination,
  initialSidebar: number,
  startWidth: number,
  items: Bubble[]
) {
  const page = destination.element.hasAttribute('data-sidebar-content-shell')
    ? column.closest<HTMLElement>('[data-app-page-column]')
    : null
  const target = page
    ? page.getBoundingClientRect().width + initialSidebar - destination.width
    : destination.width
  const style = (page ?? destination.element).style
  const min = style.minWidth
  const max = style.maxWidth
  const bodies = page
    ? []
    : (column
        .closest('[data-workspace-shell-content]')
        ?.querySelectorAll('[data-tab-group-body-id]') ?? [])
  const margins = Array.from(bodies)
    .flatMap((body) => body.getAnimations())
    .filter(
      (a): a is CSSTransition =>
        a instanceof CSSTransition && a.transitionProperty.startsWith('margin')
    )
  const times = margins.map((a) => a.currentTime)
  const minHeight = column.style.minBlockSize
  const runway = column.getBoundingClientRect().height

  try {
    column.style.minBlockSize = `${runway}px`
    for (const a of margins) {
      if (a.effect) {
        a.currentTime = Number(a.effect.getTiming().duration)
      }
    }
    style.minWidth = style.maxWidth = `${Math.max(0, target)}px`
    if (Math.abs(column.getBoundingClientRect().width - startWidth) < 1) {
      return []
    }
    return items.map(({ content, bubble }) => {
      const box = bubble.getBoundingClientRect()
      return {
        width: content.getBoundingClientRect().width,
        height: box.height,
        bubbleWidth: box.width
      }
    })
  } finally {
    style.minWidth = min
    style.maxWidth = max
    column.style.minBlockSize = minHeight
    margins.forEach((a, i) => {
      a.currentTime = times[i]
    })
  }
}

type CachedEndpoint = {
  target: number
  source: number
  width: number
  content: HTMLElement[]
  endpoints: ReturnType<typeof measureEndpoints>
}
const endpointCache = new WeakMap<HTMLElement, CachedEndpoint>()

export function readBubbleEndpoints(
  column: HTMLElement,
  destination: SidebarDestination,
  source: number,
  width: number,
  items: Bubble[]
) {
  const cached = endpointCache.get(column)
  if (
    destination.element.hasAttribute('data-sidebar-content-shell') &&
    cached?.target === destination.width &&
    cached.source === source &&
    cached.width === width &&
    cached.content.length === items.length &&
    items.every((item, i) => item.content === cached.content[i])
  ) {
    return cached.endpoints
  }
  return measureEndpoints(column, destination, source, width, items)
}

/** Measure the mounted slice at rest so a button press can start in the current frame. */
export function observeBubbleEndpoints(scroller: HTMLElement, moving: () => boolean): () => void {
  const column = scroller.querySelector<HTMLElement>('[data-native-chat-transcript-column]')
  if (
    !column ||
    typeof requestIdleCallback !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return () => {}
  }
  let idle = 0
  let quiet = 0
  const prepare = () => {
    const shell = document.querySelector<HTMLElement>(
      '[data-sidebar-content-shell][data-sidebar-expanded-width]'
    )
    if (
      !shell ||
      shell.dataset.sidebarResizing === 'true' ||
      moving() ||
      !column.isConnected ||
      !scroller.clientWidth
    ) {
      return
    }
    const source = shell.getBoundingClientRect().width
    const expanded = Number(shell.dataset.sidebarExpandedWidth)
    if (source !== APP_RAIL_WIDTH && source !== expanded) {
      return
    }
    const target = source === APP_RAIL_WIDTH ? expanded : APP_RAIL_WIDTH
    const width = column.getBoundingClientRect().width
    const items = Array.from(
      column.querySelectorAll<HTMLElement>('[data-chat-bubble-content]'),
      (content) => ({ content, bubble: content.parentElement! })
    )
    if (!items.length || !width) {
      return
    }
    const top = scroller.scrollTop
    const endpoints = measureEndpoints(
      column,
      { element: shell, width: target },
      source,
      width,
      items
    )
    if (scroller.scrollTop !== top) {
      scroller.scrollTop = top
    }
    endpointCache.set(column, {
      source,
      target,
      width,
      content: items.map((item) => item.content),
      endpoints
    })
  }
  const invalidate = () => {
    endpointCache.delete(column)
    clearTimeout(quiet)
    cancelIdleCallback(idle)
    if (!moving()) {
      quiet = window.setTimeout(() => {
        idle = requestIdleCallback(prepare)
      }, 100)
    }
  }
  const size = new ResizeObserver(invalidate)
  size.observe(scroller)
  size.observe(column)
  const changes = new MutationObserver((records) => {
    if (records.some((record) => record.target !== column || record.attributeName !== 'style')) {
      invalidate()
    }
  })
  changes.observe(column, { childList: true, characterData: true, subtree: true, attributes: true })
  invalidate()
  return () => {
    clearTimeout(quiet)
    cancelIdleCallback(idle)
    changes.disconnect()
    size.disconnect()
    endpointCache.delete(column)
  }
}
