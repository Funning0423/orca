import { useEffect } from 'react'

const INK_ATTRIBUTE = 'data-glass-palette-ink'
const TINT_SURFACE =
  '[data-sidebar-bots-split], [data-sidebar-projects-module], [data-sidebar-footer-toolbar], [data-app-rail-group="primary"]'
const TAB_STRIP = '[data-workspace-chrome] [data-tab-group-strip-id]'

const INK_CROSSOVER = 0.55

type TrackedTint = {
  animation: CSSTransition
  tint: HTMLElement
  effect: KeyframeEffect
  from: number
  to: number
  settled: boolean
}

function shade(value: unknown): number {
  if (typeof value !== 'string' || !value.startsWith('invert(')) {
    return Number.NaN
  }
  return Number.parseFloat(value.slice(7)) / (value.includes('%') ? 100 : 1)
}

export function useGlassPaletteInk(): void {
  useEffect(() => {
    const root = document.documentElement
    const tints = new Map<HTMLElement, TrackedTint>()
    let frame: number | undefined

    const update = (): void => {
      frame = undefined
      const moving: { scope: HTMLElement; track: TrackedTint; crossed: boolean }[] = []
      for (const [scope, track] of tints) {
        if (!scope.isConnected || !track.tint.isConnected || track.settled) {
          tints.delete(scope)
          scope.removeAttribute(INK_ATTRIBUTE)
          continue
        }
        const progress = track.effect.getComputedTiming().progress ?? 0
        const cutoff = (INK_CROSSOVER - track.from) / (track.to - track.from)
        moving.push({ scope, track, crossed: progress >= cutoff })
      }
      let pending = false
      for (const { scope, track, crossed } of moving) {
        // Tint tracks heading to the same palette switch foregrounds in the same paint.
        const ready =
          crossed &&
          moving.every(({ track: other, crossed: otherCrossed }) => {
            const sameChange =
              track.to >= INK_CROSSOVER === other.to >= INK_CROSSOVER &&
              track.from >= INK_CROSSOVER === other.from >= INK_CROSSOVER
            return !sameChange || otherCrossed
          })
        const ink = (ready ? track.to : track.from) >= INK_CROSSOVER ? 'light' : 'dark'
        if (scope.getAttribute(INK_ATTRIBUTE) !== ink) {
          scope.setAttribute(INK_ATTRIBUTE, ink)
        }
        pending = pending || !ready
      }
      if (pending) {
        frame = window.requestAnimationFrame(update)
      }
    }

    const scheduleUpdate = (): void => {
      if (frame === undefined) {
        frame = window.requestAnimationFrame(update)
      }
    }

    const sync = (event: TransitionEvent): void => {
      const tint = event.target
      if (
        event.propertyName !== 'filter' ||
        event.pseudoElement !== '::after' ||
        !(tint instanceof HTMLElement)
      ) {
        return
      }
      const scope = tint.matches(TAB_STRIP)
        ? tint
        : tint.matches(TINT_SURFACE)
          ? tint.closest<HTMLElement>('[data-app-left-column]')
          : null
      if (!scope) {
        return
      }
      const animation =
        'animation' in event && event.animation instanceof CSSTransition
          ? event.animation
          : undefined
      if (!animation) {
        return
      }
      const previous = tints.get(scope)
      if (event.type !== 'transitionrun') {
        if (previous?.animation === animation) {
          // A replacement transition can claim the ink before the next paint.
          previous.settled = true
          scheduleUpdate()
        }
        return
      }
      const effect = animation.effect
      if (!(effect instanceof KeyframeEffect)) {
        return
      }
      const keyframes = effect.getKeyframes()
      const first = keyframes[0]
      const last = keyframes.at(-1)
      const from = shade(first?.filter)
      const to = shade(last?.filter)
      if (!first || !Number.isFinite(from) || !Number.isFinite(to) || from === to) {
        return
      }
      tints.set(scope, { animation, tint, effect, from, to, settled: false })
      if (!scope.hasAttribute(INK_ATTRIBUTE)) {
        scope.setAttribute(INK_ATTRIBUTE, from >= INK_CROSSOVER ? 'light' : 'dark')
      }
      scheduleUpdate()
    }

    const events = ['transitionrun', 'transitionend', 'transitioncancel'] as const
    events.forEach((name) => root.addEventListener(name, sync))
    return () => {
      events.forEach((name) => root.removeEventListener(name, sync))
      if (frame !== undefined) {
        window.cancelAnimationFrame(frame)
      }
      tints.forEach((_track, scope) => {
        scope.removeAttribute(INK_ATTRIBUTE)
      })
    }
  }, [])
}
