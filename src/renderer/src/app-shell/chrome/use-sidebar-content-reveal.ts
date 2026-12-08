import { useLayoutEffect, useRef, type RefObject } from 'react'

const FOOTER_BUTTONS = '[data-sidebar-footer-toolbar] button'
const SCROLLPORTS =
  '[data-bot-sidebar-list], [data-worktree-sidebar], [data-sidebar-content-viewport]'
const ROWS = [
  '[data-sidebar-reveal-header]',
  '[data-bot-sidebar-list] :is([data-worktree-card-surface], [data-bot-panel-row], [data-bot-sidebar-chat])',
  '[data-worktree-virtual-row]',
  FOOTER_BUTTONS
].join(', ')
const CONTROL_TRAVEL = 6
const ROW_TRAVEL = 12
const EXPAND_PHASE_DELAY = 198
const REVEAL_DURATION = 242
const CLOSE_DURATION = 200
const LAST_ROW_DELAY = 140
const MAX_ANIMATED_ROWS = 18

type Reveal = {
  movement: Animation
  from: number
  to: number
}

/**
 * Restores baseline 4fa98a63f573 vertical row settlement with pure GPU `translate` (zero opacity
 * fade) and in-flight progress retention for mid-flight reversals, bounded to visible viewport rows.
 */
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
    const visible = all
      .flatMap((node) => {
        if (node.closest('[data-sidebar-drag-active]') || node.contains(document.activeElement)) {
          return []
        }
        const bounds = box(node)
        if (bounds.width === 0 || bounds.height === 0) {
          return []
        }
        const dropsIn = !node.matches(FOOTER_BUTTONS)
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
      .sort((a, b) => a.top - b.top)
      .slice(0, MAX_ANIMATED_ROWS)

    animations.forEach(({ movement }) => {
      movement.cancel()
    })
    animations.clear()

    const step = Math.min(10, LAST_ROW_DELAY / Math.max(1, visible.length - 1))
    const hadInFlight = previous.size > 0
    visible.forEach(({ node, dropsIn }, index) => {
      const from = previous.get(node) ?? (open ? 0 : 1)
      const to = Number(open)
      if (open && Math.abs(from - to) < 0.01) {
        return
      }
      const travelX = dropsIn ? 0 : CONTROL_TRAVEL
      const travelY = dropsIn ? ROW_TRAVEL : 0
      const baseDelay = open && !hadInFlight ? EXPAND_PHASE_DELAY : 0
      const timing: KeyframeAnimationOptions = {
        delay: open && !previous.has(node) ? baseDelay + index * step : 0,
        duration: open ? Math.max(80, REVEAL_DURATION * (1 - from)) : CLOSE_DURATION,
        easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
        fill: 'backwards'
      }
      const progress = [from, to]
      const movement = node.animate(
        progress.map((value) => ({
          translate: `${(value - 1) * travelX}px ${(value - 1) * travelY}px`
        })),
        { ...timing, composite: 'add' }
      )
      animations.set(node, { movement, from, to })
      movement.onfinish = () => {
        if (animations.get(node)?.movement === movement) {
          animations.delete(node)
        }
      }
    })
  }, [columnRef, open])
}
