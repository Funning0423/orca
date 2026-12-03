import { useEffect, type RefObject } from 'react'

const LISTS = '[data-bot-sidebar-list], [data-worktree-sidebar]'
const MAX_DISPLACEMENT = 22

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
  let displacement = 0
  let release: ReturnType<typeof setTimeout> | undefined

  function reset(): void {
    active?.style.removeProperty('--sidebar-scroll-stretch')
    active = null
    displacement = 0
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
    if (event.cancelable && remaining <= 1) {
      event.preventDefault()
    }
    if (active !== content) {
      reset()
      active = content
    }
    const distance =
      event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? event.deltaY : event.deltaY * 16
    displacement = Math.max(
      -MAX_DISPLACEMENT,
      Math.min(MAX_DISPLACEMENT, displacement - distance * 0.22)
    )
    content.style.setProperty('--sidebar-scroll-stretch', `${displacement}px`)
    clearTimeout(release)
    release = setTimeout(reset, 70)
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
