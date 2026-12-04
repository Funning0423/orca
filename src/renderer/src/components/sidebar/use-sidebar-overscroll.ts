import { useEffect, type RefObject } from 'react'

const LISTS = '[data-bot-sidebar-list], [data-worktree-sidebar]'
const MODULES = '[data-sidebar-bots-split], [data-sidebar-projects-module]'
const VIEWPORT = '[data-sidebar-content-viewport]'
const CONTENT_SELECTOR = '[data-sidebar-scroll-content]'
const RESISTANCE = 0.55
const MAX_EXTENT_PX = 40
const MIN_EXTENT_PX = 18
const WHEEL_RELEASE_MS = 64
const SPRING_RATE = 20
const SETTLE_DISPLACEMENT_PX = 0.15
const INERTIA_TAIL_DELTA_PX = 3.5
const INERTIA_TAIL_COOLDOWN_MS = 140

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

function remainingScroll(list: HTMLElement, delta: number): number {
  return delta < 0 ? list.scrollTop : list.scrollHeight - list.clientHeight - list.scrollTop
}

function resolveExtent(list: HTMLElement): number {
  return Math.min(MAX_EXTENT_PX, Math.max(MIN_EXTENT_PX, list.clientHeight * 0.12))
}

function travelToDisplacement(travel: number, extent: number): number {
  if (travel === 0) {
    return 0
  }
  return Math.sign(travel) * extent * (1 - 1 / (1 + (RESISTANCE * Math.abs(travel)) / extent))
}

function displacementToTravel(displacement: number, extent: number): number {
  const abs = Math.abs(displacement)
  if (abs <= SETTLE_DISPLACEMENT_PX) {
    return 0
  }
  const clamped = Math.min(abs, extent * 0.92)
  return Math.sign(displacement) * (extent / RESISTANCE) * (clamped / (extent - clamped))
}

export function attachSidebarOverscroll(root: HTMLElement): () => void {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let active: HTMLElement | null = null
  let activeList: HTMLElement | null = null
  let activeExtent = MIN_EXTENT_PX
  let travel = 0
  let displacement = 0
  let peakAbsDelta = 0
  let previousAbsDelta = 0
  let decliningSamples = 0
  let tailCooldownUntilMs = 0
  let tailCooldownSign = 0
  let tailCeiling = INERTIA_TAIL_DELTA_PX
  let tailList: HTMLElement | null = null
  let releaseTimer: ReturnType<typeof setTimeout> | undefined
  let springRaf = 0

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
    activeList = null
    travel = 0
    displacement = 0
    peakAbsDelta = 0
    previousAbsDelta = 0
    decliningSamples = 0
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
    const startedAt = performance.now()
    const initialDisplacement = displacement
    const step = (now: number): void => {
      if (!active || !active.isConnected) {
        clearNow()
        return
      }
      // The critically damped return follows elapsed time even if the renderer misses frames.
      const progress = Math.max(0, now - startedAt) * (SPRING_RATE / 1000)
      displacement = initialDisplacement * (1 + progress) * Math.exp(-progress)
      if (Math.abs(displacement) < SETTLE_DISPLACEMENT_PX) {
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
    const target = event.target
    if (!(target instanceof Element)) {
      return
    }
    const innerList = target.closest<HTMLElement>(LISTS)
    const list = innerList ?? target.closest(MODULES)?.querySelector<HTMLElement>(LISTS)
    const content = list?.querySelector<HTMLElement>(CONTENT_SELECTOR)
    if (!list || !content || list.clientHeight === 0) {
      return
    }
    const viewport = !innerList ? target.closest<HTMLElement>(VIEWPORT) : null
    if (
      (viewport && remainingScroll(viewport, event.deltaY) > 1) ||
      remainingScroll(list, event.deltaY) > 1
    ) {
      if (activeList === list) {
        clearNow()
      }
      return
    }

    const distance =
      event.deltaMode === WheelEvent.DOM_DELTA_PIXEL
        ? event.deltaY
        : event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? list.clientHeight : 16)
    const absDistance = Math.abs(distance)
    const direction = Math.sign(-distance)
    const now = performance.now()
    const hasMomentum = 'momentum' in event && event.momentum === true
    const sameDirection = active === content && direction === Math.sign(displacement)

    if (active && active !== content) {
      clearNow()
    }
    if (!sameDirection) {
      peakAbsDelta = 0
      decliningSamples = 0
      previousAbsDelta = 0
    }
    if (!hasMomentum && sameDirection && absDistance < previousAbsDelta * 0.88) {
      decliningSamples++
    } else {
      decliningSamples = 0
    }
    peakAbsDelta = Math.max(peakAbsDelta, absDistance)
    previousAbsDelta = absDistance
    const decaying =
      !hasMomentum && sameDirection && decliningSamples >= 2 && absDistance <= peakAbsDelta * 0.35
    const inTailCooldown =
      list === tailList &&
      direction === tailCooldownSign &&
      now <= tailCooldownUntilMs &&
      absDistance <= tailCeiling

    if (hasMomentum || decaying || inTailCooldown) {
      tailList = list
      tailCooldownSign = direction
      tailCeiling = Math.max(INERTIA_TAIL_DELTA_PX, absDistance)
      tailCooldownUntilMs = now + INERTIA_TAIL_COOLDOWN_MS
      if (active === content) {
        release()
      }
      return
    }

    if (springRaf !== 0) {
      cancelAnimationFrame(springRaf)
      springRaf = 0
      travel = displacementToTravel(displacement, activeExtent)
    }

    const extent = resolveExtent(list)
    active = content
    activeList = list
    activeExtent = extent
    const maxTravel = extent * 4
    const nextTravel = Math.max(-maxTravel, Math.min(maxTravel, travel - distance))
    const crossedZero = travel !== 0 && Math.sign(nextTravel) !== Math.sign(travel)
    if (nextTravel === 0 || crossedZero) {
      clearNow()
      return
    }

    travel = nextTravel
    displacement = travelToDisplacement(travel, extent)
    content.style.translate = `0px ${displacement.toFixed(2)}px`
    scheduleRelease()
  }

  function onScroll(event: Event): void {
    if (!active) {
      return
    }
    const list = event.target instanceof Element ? event.target.closest<HTMLElement>(LISTS) : null
    if (!list || list !== activeList) {
      return
    }
    const atTop = list.scrollTop <= 1
    const atBottom = list.scrollHeight - list.clientHeight - list.scrollTop <= 1
    if ((displacement > 0 && !atTop) || (displacement < 0 && !atBottom)) {
      clearNow()
    }
  }

  function release(): void {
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
  root.addEventListener('pointerdown', release, { capture: true, passive: true })
  root.addEventListener('pointercancel', release, { passive: true })
  window.addEventListener('blur', release)
  document.addEventListener('visibilitychange', onVisibilityChange)
  reducedMotion.addEventListener('change', onMotionPreference)
  return () => {
    root.removeEventListener('wheel', onWheel, true)
    root.removeEventListener('scroll', onScroll, true)
    root.removeEventListener('pointerdown', release, true)
    root.removeEventListener('pointercancel', release)
    window.removeEventListener('blur', release)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    reducedMotion.removeEventListener('change', onMotionPreference)
    clearAll()
  }
}
