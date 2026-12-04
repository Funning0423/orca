import { useLayoutEffect, useRef, type RefObject } from 'react'

const SEARCH = '[data-sidebar-search-trigger]'
const FOOTER_BUTTONS = '[data-sidebar-footer-toolbar] button'
const SCROLLPORTS =
  '[data-bot-sidebar-list], [data-worktree-sidebar], [data-sidebar-content-viewport]'
const ROWS = [
  SEARCH,
  '[data-sidebar-reveal-header]',
  '[data-bot-sidebar-list] :is([data-worktree-card-surface], [data-bot-panel-row], [data-bot-sidebar-chat])',
  '[data-worktree-virtual-row]',
  FOOTER_BUTTONS
].join(', ')
const CONTROL_TRAVEL = 8
const ROW_TRAVEL = 10
const REVEAL_DURATION = 300
const CLOSE_DURATION = 185
const SEARCH_CLOSE_DURATION = 580
const LAST_ROW_DELAY = 235

type Reveal = {
  movement: Animation
  ink: Animation
  from: number
  to: number
}

export function useSidebarContentReveal(
  columnRef: RefObject<HTMLDivElement | null>,
  open: boolean
): void {
  const previousOpen = useRef(open)
  const reveals = useRef(new Map<HTMLElement, Reveal>())

  useLayoutEffect(() => {
    const column = columnRef.current
    if (!column) {
      return
    }
    const animations = reveals.current
    const cancel = (node: HTMLElement, reveal: Reveal): void => {
      reveal.movement.cancel()
      reveal.ink.cancel()
      animations.delete(node)
    }
    const cancelAll = (): void => {
      animations.forEach((reveal, node) => cancel(node, reveal))
    }
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onFocus = (event: FocusEvent): void => {
      animations.forEach((reveal, node) => {
        if (event.target instanceof Node && node.contains(event.target)) {
          cancel(node, reveal)
        }
      })
    }
    column.addEventListener('focusin', onFocus)
    preference.addEventListener('change', cancelAll)
    return () => {
      column.removeEventListener('focusin', onFocus)
      preference.removeEventListener('change', cancelAll)
      cancelAll()
    }
  }, [columnRef])

  useLayoutEffect(() => {
    const column = columnRef.current
    if (!column || previousOpen.current === open) {
      return
    }
    previousOpen.current = open
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return
    }

    const animations = reveals.current
    const previous = new Map<HTMLElement, number>()
    animations.forEach(({ movement, from, to }, node) => {
      const progress = movement.effect?.getComputedTiming().progress ?? 0
      previous.set(node, from + (to - from) * progress)
    })

    const clips = new Map<Element, DOMRect>()
    const box = (node: Element): DOMRect => {
      let rect = clips.get(node)
      if (!rect) {
        rect = node.getBoundingClientRect()
        clips.set(node, rect)
      }
      return rect
    }
    const all = [...column.querySelectorAll<HTMLElement>(ROWS)]
    const hasRollingSearch = all.some((node) => node.hasAttribute('data-rolling-sidebar-search'))
    const visible = all.flatMap((node) => {
      if (
        (hasRollingSearch &&
          node.matches(SEARCH) &&
          !node.hasAttribute('data-rolling-sidebar-search')) ||
        node.closest('[data-sidebar-drag-active]') ||
        node.contains(document.activeElement)
      ) {
        return []
      }
      const bounds = box(node)
      if (bounds.width === 0 || bounds.height === 0) {
        return []
      }
      const dropsIn = !node.matches(`${SEARCH}, ${FOOTER_BUTTONS}`)
      // Keep a partly clipped row in the same slot when its reveal reverses.
      const restOffset = dropsIn ? (1 - (previous.get(node) ?? 1)) * ROW_TRAVEL : 0
      let top = bounds.top + restOffset
      let bottom = bounds.bottom + restOffset
      for (
        let port = node.closest(SCROLLPORTS);
        port;
        port = port.parentElement?.closest(SCROLLPORTS) ?? null
      ) {
        const limit = box(port)
        top = Math.max(top, limit.top)
        bottom = Math.min(bottom, limit.bottom)
      }
      return bottom > top ? [{ node, top, dropsIn }] : []
    })
    visible.sort((a, b) => a.top - b.top)

    animations.forEach(({ movement, ink }) => {
      movement.cancel()
      ink.cancel()
    })
    animations.clear()

    const step = Math.min(17, LAST_ROW_DELAY / Math.max(1, visible.length - 1))
    visible.forEach(({ node, dropsIn }, index) => {
      const from = previous.get(node) ?? (open ? 0 : 1)
      const to = Number(open)
      if (open && Math.abs(from - to) < 0.01) {
        return
      }
      const rollingSearch = node.hasAttribute('data-rolling-sidebar-search')
      const travelX = dropsIn || rollingSearch ? 0 : CONTROL_TRAVEL
      const travelY = dropsIn ? ROW_TRAVEL : 0
      const closeDuration = rollingSearch ? SEARCH_CLOSE_DURATION : CLOSE_DURATION
      const timing: KeyframeAnimationOptions = {
        delay: open && !previous.has(node) ? index * step : 0,
        duration: open ? Math.max(75, REVEAL_DURATION * (1 - from)) : closeDuration,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'backwards'
      }
      const progress = [from, to]
      const movement = node.animate(
        progress.map((value) => ({
          translate: `${(value - 1) * travelX}px ${(value - 1) * travelY}px`
        })),
        { ...timing, composite: 'add' }
      )
      const ink = node.animate(
        progress.map((opacity) => ({ opacity })),
        timing
      )
      animations.set(node, { movement, ink, from, to })
      movement.onfinish = () => {
        if (animations.get(node)?.movement === movement) {
          animations.delete(node)
        }
      }
    })
  }, [columnRef, open])
}
