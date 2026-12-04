import { useEffect, type RefObject } from 'react'

const LISTS = '[data-bot-sidebar-list], [data-worktree-sidebar]'
const CONTENT_SELECTOR = '[data-sidebar-scroll-content]'
const RESISTANCE = 0.55
const MAX_EXTENT_PX = 40
const MIN_EXTENT_PX = 18
const WHEEL_RELEASE_MS = 64
const SPRING_STIFFNESS = 320
const SPRING_DAMPING = 34
const SETTLE_DISPLACEMENT_PX = 0.15
const SETTLE_VELOCITY_PX = 1
// Small decaying deltas after a flick are macOS trackpad momentum tail frames; don't let them
// freeze the list at peak displacement or cancel an active spring-back.
const INERTIA_TAIL_DELTA_PX = 3.5
const INERTIA_TAIL_HOLD_MS = 90
const INERTIA_TAIL_COOLDOWN_MS = 280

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
  let activeExtent = MIN_EXTENT_PX
  let travel = 0
  let displacement = 0
  let velocity = 0
  let peakAbsDelta = 0
  let lastStrongWheelMs = 0
  let tailCooldownUntilMs = 0
  let tailCooldownSign = 0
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
    peakAbsDelta = 0
    lastStrongWheelMs = 0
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
        if (tailCooldownSign === 0 && displacement !== 0) {
          tailCooldownSign = Math.sign(displacement)
        }
        tailCooldownUntilMs = performance.now() + INERTIA_TAIL_COOLDOWN_MS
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

    const distance =
      event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? event.deltaY : event.deltaY * 16
    const absDistance = Math.abs(distance)
    const now = performance.now()
    const extent = resolveExtent(list)

    if (active && active !== content) {
      clearNow()
    }

    const sameOverscrollDirection =
      active === content && displacement !== 0 && Math.sign(-distance) === Math.sign(displacement)
    const inSettledTailCooldown =
      !active &&
      absDistance <= INERTIA_TAIL_DELTA_PX &&
      now <= tailCooldownUntilMs &&
      Math.sign(-distance) === tailCooldownSign
    if (inSettledTailCooldown) {
      tailCooldownUntilMs = now + INERTIA_TAIL_COOLDOWN_MS
      return
    }
    const isInertiaTail =
      sameOverscrollDirection &&
      absDistance <= INERTIA_TAIL_DELTA_PX &&
      (springRaf !== 0 ||
        (peakAbsDelta >= INERTIA_TAIL_DELTA_PX * 2 &&
          now - lastStrongWheelMs >= INERTIA_TAIL_HOLD_MS))

    if (isInertiaTail) {
      tailCooldownSign = Math.sign(displacement)
      if (springRaf === 0 && releaseTimer === undefined) {
        startSpringBack()
      }
      return
    }

    if (springRaf !== 0) {
      cancelAnimationFrame(springRaf)
      springRaf = 0
      velocity = 0
      travel = displacementToTravel(displacement, activeExtent)
    }

    active = content
    activeExtent = extent
    if (absDistance > INERTIA_TAIL_DELTA_PX) {
      peakAbsDelta = Math.max(peakAbsDelta, absDistance)
      lastStrongWheelMs = now
    } else if (lastStrongWheelMs === 0) {
      lastStrongWheelMs = now
    }

    const maxTravel = extent * 4
    const nextTravel = Math.max(-maxTravel, Math.min(maxTravel, travel - distance))
    const crossedZero = travel !== 0 && Math.sign(nextTravel) !== Math.sign(travel)
    if (nextTravel === 0 || crossedZero) {
      clearNow()
      return
    }

    travel = nextTravel
    displacement = travelToDisplacement(travel, extent)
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
  root.addEventListener('pointercancel', onReleaseTrigger, { passive: true })
  window.addEventListener('blur', onReleaseTrigger)
  document.addEventListener('visibilitychange', onVisibilityChange)
  reducedMotion.addEventListener('change', onMotionPreference)
  return () => {
    root.removeEventListener('wheel', onWheel, true)
    root.removeEventListener('scroll', onScroll, true)
    root.removeEventListener('pointerdown', onReleaseTrigger, true)
    root.removeEventListener('pointercancel', onReleaseTrigger)
    window.removeEventListener('blur', onReleaseTrigger)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    reducedMotion.removeEventListener('change', onMotionPreference)
    clearAll()
  }
}
