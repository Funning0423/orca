import { APP_RAIL_WIDTH } from '@/components/app-rail/app-rail-layout'
import { beginSidebarAnimationFlight, type SidebarFlightHandle } from './sidebar-animation-flight'
import { consumePremeasuredChatColumnWidths } from './sidebar-toggle-snapshot'
import { measureSidebarMorph } from './sidebar-morph-dom'

export type LeftSidebarMorphController = {
  prepareSnapshot: (nextOpen: boolean, expandedWidth: number) => void
  transitionTo: (open: boolean, expandedWidth: number) => void
  cancel: () => void
}

type Geometry = NonNullable<ReturnType<typeof measureSidebarMorph>>
type Flight = {
  geometry: Geometry
  animations: Animation[]
  lock: SidebarFlightHandle | null
  endpoint: ResizeObserver
}

export function createLeftSidebarMorphController(
  column: HTMLElement,
  initialOpen: boolean
): LeftSidebarMorphController {
  let sharedRail: HTMLElement | null = null
  let motionSurfaces: NodeListOf<HTMLElement> | undefined
  function markMotionSurfaces(active: boolean): void {
    if (active) {
      motionSurfaces = column.querySelectorAll<HTMLElement>(
        [
          '.titlebar-left',
          '[data-app-rail-slot]',
          '[data-sidebar-controls-row]',
          '[data-sidebar-controls-row] > button',
          '[data-sidebar-motion-stage]',
          '[data-app-rail-item]',
          '[data-app-rail-item="workspaces"] > [data-rail-face]',
          '[data-sidebar-bots-split]',
          '[data-sidebar-projects-module]',
          '[data-app-rail-group]'
        ].join(',')
      )
    }
    for (const surface of motionSurfaces ?? []) {
      surface.toggleAttribute('data-sidebar-animating', active)
    }
    if (!active) {
      sharedRail?.removeAttribute('data-sidebar-shared-shell')
      sharedRail = null
      motionSurfaces = undefined
    }
  }
  let settledOpen = initialOpen
  let active: Flight | null = null
  let snapshot: { geometry: Geometry; nextOpen: boolean; time: number } | null = null
  let cached: { geometry: Geometry; windowHeight: number } | null = null

  const effects = new WeakMap<Geometry, KeyframeEffect[]>()
  function effectsFor(geometry: Geometry): KeyframeEffect[] {
    const previous = effects.get(geometry)
    if (previous) {
      return previous
    }
    const prepared = geometry.tracks.map(
      ({ element, pseudoElement, closed, intermediate = [], open }) =>
        new KeyframeEffect(element, [closed, ...intermediate, open], {
          duration: geometry.duration,
          easing: geometry.easing,
          fill: 'both',
          pseudoElement
        })
    )
    effects.set(geometry, prepared)
    return prepared
  }

  const hasCurrentControls = (geometry: Geometry): boolean =>
    geometry.search ===
      column.querySelector('[data-sidebar-controls-row] [data-sidebar-search-trigger]') &&
    geometry.tracks.every(({ element }) => element.isConnected)

  const reusableCachedGeometry = (width: number): Geometry | null =>
    cached &&
    cached.geometry.expandedWidth === width &&
    cached.windowHeight === window.innerHeight &&
    hasCurrentControls(cached.geometry)
      ? cached.geometry
      : null

  const preparedGeometry = (open: boolean, width: number): Geometry | null =>
    (snapshot?.nextOpen === open &&
    snapshot.geometry.expandedWidth === width &&
    hasCurrentControls(snapshot.geometry) &&
    performance.now() - snapshot.time < 120
      ? snapshot.geometry
      : null) ?? (open ? reusableCachedGeometry(width) : null)

  const finish = (open?: boolean): void => {
    if (!active) {
      return
    }
    const { animations, geometry, lock, endpoint } = active
    endpoint.disconnect()
    active = null
    if (open !== undefined) {
      settledOpen = open
      geometry.shell.style.width = `${open ? geometry.expandedWidth : APP_RAIL_WIDTH}px`
    }
    lock?.release()
    for (const animation of animations) {
      animation.onfinish = null
      animation.oncancel = null
      animation.cancel()
    }
    markMotionSurfaces(false)
  }

  return {
    prepareSnapshot(nextOpen, expandedWidth) {
      if (preparedGeometry(nextOpen, expandedWidth)) {
        return
      }
      snapshot = null
      if (active || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return
      }
      const time = performance.now()
      const geometry = measureSidebarMorph(column, expandedWidth)
      if (geometry) {
        effectsFor(geometry)
        snapshot = { geometry, nextOpen, time }
        cached = { geometry, windowHeight: window.innerHeight }
      }
    },
    transitionTo(open, expandedWidth) {
      const prepared = preparedGeometry(open, expandedWidth)
      snapshot = null
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        finish(open)
        settledOpen = open
        const shell = column.querySelector<HTMLElement>('[data-sidebar-content-shell]')
        if (shell) {
          shell.style.width = `${open ? expandedWidth : APP_RAIL_WIDTH}px`
        }
        return
      }
      const now = Number(document.timeline.currentTime ?? performance.now())
      const rate = open ? 1 : -1
      let reversalStart: number | undefined
      if (
        active &&
        active.geometry.expandedWidth === expandedWidth &&
        active.geometry.shell.isConnected
      ) {
        active.lock ??= beginSidebarAnimationFlight('left', consumePremeasuredChatColumnWidths())
        active.lock.reverseChat()
        const position = Number(active.animations[0].currentTime)
        reversalStart = now - position / rate
      } else {
        finish()
        const geometry = prepared ?? measureSidebarMorph(column, expandedWidth)
        if (!geometry) {
          settledOpen = open
          return
        }
        cached = { geometry, windowHeight: window.innerHeight }
        const widths = consumePremeasuredChatColumnWidths()
        const lock = beginSidebarAnimationFlight('left', widths, {
          container: geometry.shell,
          targetWidth: open ? expandedWidth : APP_RAIL_WIDTH,
          duration: geometry.duration,
          easing: geometry.easing
        })
        markMotionSurfaces(true)
        if (
          geometry.tracks.some(({ element }) => element.hasAttribute('data-sidebar-search-trigger'))
        ) {
          sharedRail = column.querySelector('[data-app-rail-group="primary"]')
          sharedRail?.setAttribute('data-sidebar-shared-shell', '')
        }
        const animations = effectsFor(geometry).map(
          (effect) => new Animation(effect, document.timeline)
        )
        // A paused or reversed document timeline can reach its final layout before its finish event.
        const endpoint = new ResizeObserver(([entry]) => {
          const lead = animations[0]
          if (active?.animations[0] !== lead) {
            return
          }
          const expanding = lead.playbackRate > 0
          const target = expanding ? expandedWidth : APP_RAIL_WIDTH
          if (entry.borderBoxSize[0]?.inlineSize === target) {
            active.lock?.release()
            active.lock = null
          }
        })
        active = { geometry, animations, lock, endpoint }
        endpoint.observe(geometry.shell, { box: 'border-box' })
      }
      // Every property uses the same document clock. Reversing preserves its sampled position.
      for (const animation of active.animations) {
        animation.playbackRate = rate
        if (reversalStart !== undefined) {
          animation.startTime = reversalStart
        } else {
          animation.currentTime = settledOpen ? active.geometry.duration : 0
          animation.play()
        }
      }
      const lead = active.animations[0]
      lead.oncancel = () => {
        if (active?.animations[0] === lead) {
          finish(open)
        }
      }
      lead.onfinish = () => {
        if (active?.animations[0] === lead && lead.playState === 'finished') {
          finish(open)
        }
      }
    },
    cancel() {
      snapshot = null
      finish()
    }
  }
}
