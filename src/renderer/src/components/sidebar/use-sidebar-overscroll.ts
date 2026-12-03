import { useEffect, type RefObject } from 'react'

const LISTS = '[data-bot-sidebar-list], [data-worktree-sidebar]'
const RESISTANCE = 0.55
const WHEEL_RELEASE_MS = 115

export function useSidebarOverscroll(
  ref: RefObject<HTMLDivElement | null>,
  enabled: boolean
): void {
  useEffect(() => {
    const root = ref.current
    if (!root || !enabled) {
      return
    }
    return attachSidebarOverscroll(root)
  }, [ref, enabled])
}

function attachSidebarOverscroll(root: HTMLDivElement): () => void {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let active: HTMLElement | null = null
  let travel = 0
  let release: ReturnType<typeof setTimeout> | undefined

  function reset(): void {
    active?.style.removeProperty('--sidebar-scroll-stretch')
    active = null
    travel = 0
  }

  function onWheel(event: WheelEvent): void {
    if (
      reducedMotion.matches ||
      event.ctrlKey ||
      Math.abs(event.deltaY) <= Math.abs(event.deltaX)
    ) {
      return
    }
    const list = event.target instanceof Element ? event.target.closest<HTMLElement>(LISTS) : null
    const content = list?.querySelector<HTMLElement>('[data-sidebar-scroll-content]')
    if (!list || !content) {
      return
    }
    const remaining =
      event.deltaY < 0 ? list.scrollTop : list.scrollHeight - list.clientHeight - list.scrollTop
    if (remaining > 4) {
      clearTimeout(release)
      reset()
      return
    }
    if (active !== content) {
      reset()
      active = content
    }
    const distance =
      event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? event.deltaY : event.deltaY * 16
    travel -= distance
    // A reverse impulse releases the previous edge and returns control to ordinary scrolling.
    if (Math.sign(travel) === Math.sign(distance) || travel === 0) {
      clearTimeout(release)
      reset()
      return
    }
    if (event.cancelable && remaining <= 1) {
      event.preventDefault()
    }
    const extent = Math.max(1, list.clientHeight * 0.18)
    const displacement =
      Math.sign(travel) * extent * (1 - 1 / (1 + (RESISTANCE * Math.abs(travel)) / extent))
    content.style.setProperty('--sidebar-scroll-stretch', `${displacement}px`)
    clearTimeout(release)
    release = setTimeout(reset, WHEEL_RELEASE_MS)
  }

  root.addEventListener('wheel', onWheel, { capture: true, passive: false })
  reducedMotion.addEventListener('change', reset)
  return () => {
    root.removeEventListener('wheel', onWheel, true)
    reducedMotion.removeEventListener('change', reset)
    clearTimeout(release)
    reset()
  }
}
