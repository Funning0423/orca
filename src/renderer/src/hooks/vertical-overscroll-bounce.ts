import { useEffect, type RefObject } from 'react'

const RESISTANCE = 0.55
const MAX_EXTENT_PX = 40
const MIN_EXTENT_PX = 18
const WHEEL_RELEASE_MS = 64
const SPRING_RATE = 20
const SETTLE_DISPLACEMENT_PX = 0.15
const INERTIA_TAIL_DELTA_PX = 3.5
const INERTIA_TAIL_COOLDOWN_MS = 140

const IGNORED_ANCESTORS =
  '[data-sidebar-content-shell], .xterm, .monaco-editor, .cm-editor, textarea, [contenteditable="true"], webview, iframe, [data-overscroll-bounce="off"]'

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

function isVerticallyScrollable(el: HTMLElement): boolean {
  if (el.clientHeight <= 0) {
    return false
  }
  if (el.matches('[data-slot="scroll-area-viewport"]')) {
    return true
  }
  const { overflowY } = getComputedStyle(el)
  return (
    (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
    (el.scrollHeight > el.clientHeight + 1 || el.classList.contains('scrollbar-sleek'))
  )
}

function resolveScrollContainer(target: Element, root: HTMLElement): HTMLElement | null {
  if (target.closest(IGNORED_ANCESTORS)) {
    return null
  }
  let node: HTMLElement | null = target instanceof HTMLElement ? target : target.parentElement
  while (node && root.contains(node)) {
    if (isVerticallyScrollable(node)) {
      return node
    }
    node = node === root ? null : node.parentElement
  }
  return null
}

function resolveBounceTargets(list: HTMLElement): HTMLElement[] {
  const explicit = list.querySelector<HTMLElement>(
    ':scope > [data-overscroll-content], :scope > [data-sidebar-scroll-content]'
  )
  if (explicit) {
    return [explicit]
  }
  return Array.from(list.children).filter(
    (child): child is HTMLElement =>
      child instanceof HTMLElement &&
      !['fixed', 'sticky'].includes(getComputedStyle(child).position)
  )
}

function clearTargets(targets: HTMLElement[]): void {
  for (const el of targets) {
    el.style.removeProperty('translate')
  }
}

export function attachVerticalOverscroll(root: HTMLElement): () => void {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let activeList: HTMLElement | null = null
  let activeTargets: HTMLElement[] = []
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
    clearTargets(activeTargets)
    activeTargets = []
    activeList = null
    travel = 0
    displacement = 0
    peakAbsDelta = 0
    previousAbsDelta = 0
    decliningSamples = 0
  }

  function applyDisplacement(px: number): void {
    const value = `0px ${px.toFixed(2)}px`
    for (const el of activeTargets) {
      if (el.isConnected) {
        el.style.translate = value
      }
    }
  }

  function startSpringBack(): void {
    releaseTimer = undefined
    if (!activeList || !activeList.isConnected || activeTargets.length === 0) {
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
      if (!activeList || !activeList.isConnected) {
        clearNow()
        return
      }
      const progress = Math.max(0, now - startedAt) * (SPRING_RATE / 1000)
      displacement = initialDisplacement * (1 + progress) * Math.exp(-progress)
      if (Math.abs(displacement) < SETTLE_DISPLACEMENT_PX) {
        clearNow()
        return
      }
      applyDisplacement(displacement)
      springRaf = requestAnimationFrame(step)
    }
    springRaf = requestAnimationFrame(step)
  }

  function release(): void {
    if (activeList) {
      if (releaseTimer !== undefined) {
        clearTimeout(releaseTimer)
        releaseTimer = undefined
      }
      startSpringBack()
    }
  }

  function onWheel(event: WheelEvent): void {
    if (reducedMotion.matches) {
      if (activeList) {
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
    const list = resolveScrollContainer(target, root)
    if (!list) {
      return
    }
    if (remainingScroll(list, event.deltaY) > 1) {
      if (activeList === list) {
        clearNow()
      }
      return
    }
    const targets = activeList === list ? activeTargets : resolveBounceTargets(list)
    if (targets.length === 0) {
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
    const sameDirection = activeList === list && direction === Math.sign(displacement)

    if (activeList && activeList !== list) {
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
      if (activeList === list) {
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
    activeList = list
    activeTargets = targets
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
    applyDisplacement(displacement)
    if (releaseTimer !== undefined) {
      clearTimeout(releaseTimer)
    }
    releaseTimer = setTimeout(startSpringBack, WHEEL_RELEASE_MS)
  }

  function onScroll(event: Event): void {
    if (!activeList || event.target !== activeList) {
      return
    }
    const atTop = activeList.scrollTop <= 1
    const atBottom = activeList.scrollHeight - activeList.clientHeight - activeList.scrollTop <= 1
    if ((displacement > 0 && !atTop) || (displacement < 0 && !atBottom)) {
      clearNow()
    }
  }

  const onVisibilityChange = (): void => {
    if (document.hidden && activeList) {
      clearNow()
    }
  }

  root.addEventListener('wheel', onWheel, { capture: true, passive: true })
  root.addEventListener('scroll', onScroll, { capture: true, passive: true })
  root.addEventListener('pointerdown', release, { capture: true, passive: true })
  root.addEventListener('pointercancel', release, { passive: true })
  window.addEventListener('blur', release)
  document.addEventListener('visibilitychange', onVisibilityChange)
  reducedMotion.addEventListener('change', clearNow)
  return () => {
    root.removeEventListener('wheel', onWheel, true)
    root.removeEventListener('scroll', onScroll, true)
    root.removeEventListener('pointerdown', release, true)
    root.removeEventListener('pointercancel', release)
    window.removeEventListener('blur', release)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    reducedMotion.removeEventListener('change', clearNow)
    clearNow()
  }
}

export function useVerticalOverscroll(ref: RefObject<HTMLDivElement | null>, enabled = true): void {
  useEffect(() => {
    const root = ref.current
    if (!root || !enabled) {
      return
    }
    return attachVerticalOverscroll(root)
  }, [ref, enabled])
}
