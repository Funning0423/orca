import { useEffect, type RefObject } from 'react'

const LISTS = '[data-bot-sidebar-list], [data-worktree-sidebar]'
const CONTENT_SELECTOR = '[data-sidebar-scroll-content]'
const RESISTANCE = 0.55
const WHEEL_RELEASE_MS = 95
const SPRING_STIFFNESS = 280
const SPRING_DAMPING = 28
const SETTLE_DISPLACEMENT_PX = 0.15
const SETTLE_VELOCITY_PX = 1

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

function clearElement(element: HTMLElement | null): void {
  if (!element) {
    return
  }
  element.style.removeProperty('translate')
  element.style.removeProperty('--sidebar-scroll-stretch')
  element.removeAttribute('data-sidebar-scroll-released')
}

function attachSidebarOverscroll(root: HTMLDivElement): () => void {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let active: HTMLElement | null = null
  let travel = 0
  let displacement = 0
  let velocity = 0
  let releaseTimer: ReturnType<typeof setTimeout> | undefined
  let springRaf = 0
  let lastFrameMs = 0

  function stopTimers(): void {
    if (releaseTimer !== undefined) {
      clearTimeout(releaseTimer)
      releaseTimer = undefined
    }
    if (springRaf !== 0) {
      cancelAnimationFrame(springRaf)
      springRaf = 0
    }
  }

  function clearNow(): void {
    stopTimers()
    clearElement(active)
    active = null
    travel = 0
    displacement = 0
    velocity = 0
  }

  function clearAll(): void {
    clearNow()
    for (const node of root.querySelectorAll<HTMLElement>(CONTENT_SELECTOR)) {
      clearElement(node)
    }
  }

  function startSpringBack(): void {
    releaseTimer = undefined
    if (!active || !active.isConnected) {
      clearNow()
      return
    }
    if (reducedMotion.matches || Math.abs(displacement) < SETTLE_DISPLACEMENT_PX) {
      clearNow()
      return
    }
    if (springRaf !== 0) {
      return
    }
    travel = 0
    lastFrameMs = performance.now()
    const step = (now: number): void => {
      if (!active || !active.isConnected) {
        clearNow()
        return
      }
      const dt = Math.min(0.032, Math.max(0.001, (now - lastFrameMs) / 1000))
      lastFrameMs = now
      const accel = -SPRING_STIFFNESS * displacement - SPRING_DAMPING * velocity
      velocity += accel * dt
      displacement += velocity * dt
      if (
        Math.abs(displacement) < SETTLE_DISPLACEMENT_PX &&
        Math.abs(velocity) < SETTLE_VELOCITY_PX
      ) {
        clearNow()
        return
      }
      active.style.translate = `0px ${displacement.toFixed(2)}px`
      springRaf = requestAnimationFrame(step)
    }
    springRaf = requestAnimationFrame(step)
  }

  function scheduleRelease(): void {
    if (releaseTimer !== undefined) {
      clearTimeout(releaseTimer)
    }
    releaseTimer = setTimeout(startSpringBack, WHEEL_RELEASE_MS)
  }

  function onWheel(event: WheelEvent): void {
    if (reducedMotion.matches) {
      if (active) {
        clearNow()
      }
      return
    }
    if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) {
      return
    }
    const list = event.target instanceof Element ? event.target.closest<HTMLElement>(LISTS) : null
    const content = list?.querySelector<HTMLElement>(CONTENT_SELECTOR)
    if (!list || !content) {
      return
    }
    const remaining =
      event.deltaY < 0
        ? list.scrollTop
        : Math.max(0, list.scrollHeight - list.clientHeight - list.scrollTop)
    if (remaining > 4) {
      clearNow()
      return
    }
    if (active && active !== content) {
      clearNow()
    }
    if (springRaf !== 0) {
      cancelAnimationFrame(springRaf)
      springRaf = 0
      velocity = 0
    }
    active = content
    const distance =
      event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? event.deltaY : event.deltaY * 16
    const extent = Math.min(72, Math.max(1, list.clientHeight * 0.16))
    const maxTravel = extent * 4
    travel = Math.max(-maxTravel, Math.min(maxTravel, travel - distance))
    if (Math.sign(travel) === Math.sign(distance) || travel === 0) {
      clearNow()
      return
    }
    displacement =
      Math.sign(travel) * extent * (1 - 1 / (1 + (RESISTANCE * Math.abs(travel)) / extent))
    velocity = 0
    content.style.translate = `0px ${displacement.toFixed(2)}px`
    scheduleRelease()
  }

  function onScroll(event: Event): void {
    if (!active) {
      return
    }
    const list = event.target instanceof Element ? event.target.closest<HTMLElement>(LISTS) : null
    if (!list) {
      return
    }
    const atTop = list.scrollTop <= 1
    const atBottom = list.scrollHeight - list.clientHeight - list.scrollTop <= 1
    if ((displacement > 0 && !atTop) || (displacement < 0 && !atBottom)) {
      clearNow()
    }
  }

  const onReleaseTrigger = (): void => {
    if (active) {
      if (releaseTimer !== undefined) {
        clearTimeout(releaseTimer)
        releaseTimer = undefined
      }
      startSpringBack()
    }
  }
  const onVisibilityChange = (): void => {
    if (document.hidden && active) {
      clearNow()
    }
  }
  const onMotionPreference = (): void => clearAll()

  root.addEventListener('wheel', onWheel, { capture: true, passive: true })
  root.addEventListener('scroll', onScroll, { capture: true, passive: true })
  root.addEventListener('pointerdown', onReleaseTrigger, { capture: true, passive: true })
  root.addEventListener('pointerleave', onReleaseTrigger, { passive: true })
  root.addEventListener('pointercancel', onReleaseTrigger, { passive: true })
  window.addEventListener('blur', onReleaseTrigger)
  document.addEventListener('visibilitychange', onVisibilityChange)
  reducedMotion.addEventListener('change', onMotionPreference)
  return () => {
    root.removeEventListener('wheel', onWheel, true)
    root.removeEventListener('scroll', onScroll, true)
    root.removeEventListener('pointerdown', onReleaseTrigger, true)
    root.removeEventListener('pointerleave', onReleaseTrigger)
    root.removeEventListener('pointercancel', onReleaseTrigger)
    window.removeEventListener('blur', onReleaseTrigger)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    reducedMotion.removeEventListener('change', onMotionPreference)
    clearAll()
  }
}
