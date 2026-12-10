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
  lock: SidebarFlightHandle
}

export function createLeftSidebarMorphController(
  column: HTMLElement,
  initialOpen: boolean
): LeftSidebarMorphController {
  let settledOpen = initialOpen
  let active: Flight | null = null
  let snapshot: { geometry: Geometry; nextOpen: boolean; time: number } | null = null
  let cached: { geometry: Geometry; windowHeight: number } | null = null

  const reusableCachedGeometry = (width: number): Geometry | null =>
    cached &&
    cached.geometry.expandedWidth === width &&
    cached.windowHeight === window.innerHeight &&
    cached.geometry.tracks.every(({ element }) => element.isConnected)
      ? cached.geometry
      : null

  const preparedGeometry = (open: boolean, width: number): Geometry | null =>
    (snapshot?.nextOpen === open &&
    snapshot.geometry.expandedWidth === width &&
    snapshot.geometry.shell.isConnected &&
    performance.now() - snapshot.time < 120
      ? snapshot.geometry
      : null) ?? (open ? reusableCachedGeometry(width) : null)

  const finish = (open?: boolean): void => {
    if (!active) {
      return
    }
    const { animations, geometry, lock } = active
    active = null
    if (open !== undefined) {
      settledOpen = open
      geometry.shell.style.width = `${open ? geometry.expandedWidth : APP_RAIL_WIDTH}px`
    }
    lock.release()
    for (const animation of animations) {
      animation.onfinish = null
      animation.oncancel = null
      animation.cancel()
    }
    column.removeAttribute('data-sidebar-animating')
  }

  return {
    prepareSnapshot(nextOpen, expandedWidth) {
      if (nextOpen || preparedGeometry(nextOpen, expandedWidth)) {
        return
      }
      snapshot = null
      if (active || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return
      }
      const time = performance.now()
      const geometry = measureSidebarMorph(column, expandedWidth)
      if (geometry) {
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
        const position = Number(active.animations[0].currentTime)
        reversalStart = now - position / rate
      } else {
        finish()
        column.setAttribute('data-sidebar-animating', 'true')
        const geometry = prepared ?? measureSidebarMorph(column, expandedWidth)
        if (!geometry) {
          column.removeAttribute('data-sidebar-animating')
          settledOpen = open
          return
        }
        cached = { geometry, windowHeight: window.innerHeight }
        const widths = consumePremeasuredChatColumnWidths()
        const lock = beginSidebarAnimationFlight('left', widths)
        const options: KeyframeEffectOptions = {
          duration: geometry.duration,
          easing: geometry.easing,
          fill: 'both'
        }
        const animations = geometry.tracks.map(
          ({ element, closed, intermediate = [], open: expanded }) =>
            new Animation(
              new KeyframeEffect(element, [closed, ...intermediate, expanded], options),
              document.timeline
            )
        )
        active = { geometry, animations, lock }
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
