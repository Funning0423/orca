import { useEffect } from 'react'

const INK_ATTRIBUTE = 'data-glass-palette-ink'
const TINT_SURFACE = '[data-sidebar-glass-outline], [data-app-rail-group="primary"]'
const TAB_STRIP = '[data-workspace-chrome] [data-tab-group-strip-id]'

const INK_CROSSOVER = 0.55

function shade(value: unknown): number {
  if (typeof value !== 'string' || !value.startsWith('invert(')) {
    return Number.NaN
  }
  return Number.parseFloat(value.slice(7)) / (value.includes('%') ? 100 : 1)
}

export function useGlassPaletteInk(): void {
  useEffect(() => {
    const root = document.documentElement
    const frames = new Map<HTMLElement, number>()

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
      const pending = frames.get(scope)
      if (pending !== undefined) {
        window.cancelAnimationFrame(pending)
        frames.delete(scope)
      }
      const fromEvent =
        'animation' in event && event.animation instanceof CSSTransition
          ? event.animation
          : undefined
      const activeTint =
        (event.type === 'transitionrun' ? fromEvent : undefined) ??
        tint
          .getAnimations({ subtree: true })
          .find(
            (animation) =>
              animation instanceof CSSTransition &&
              animation.transitionProperty === 'filter' &&
              animation.effect instanceof KeyframeEffect &&
              animation.effect.pseudoElement === '::after' &&
              (animation.playState === 'running' || animation.pending)
          )
      const effect = activeTint?.effect
      if (!(effect instanceof KeyframeEffect)) {
        scope.removeAttribute(INK_ATTRIBUTE)
        return
      }
      const keyframes = effect.getKeyframes()
      const first = keyframes[0]
      const last = keyframes.at(-1)
      const from = shade(first?.filter)
      const to = shade(last?.filter)
      if (!first || !Number.isFinite(from) || !Number.isFinite(to) || from === to) {
        scope.removeAttribute(INK_ATTRIBUTE)
        return
      }
      const cutoff = (INK_CROSSOVER - from) / (to - from)
      const before = from >= INK_CROSSOVER ? 'light' : 'dark'
      const after = to >= INK_CROSSOVER ? 'light' : 'dark'
      const waitForContrast = (): void => {
        frames.delete(scope)
        if (!scope.isConnected || !tint.isConnected) {
          scope.removeAttribute(INK_ATTRIBUTE)
          return
        }
        // CSSTransition exposes the eased phase without forcing a computed-style read.
        const progress = effect.getComputedTiming().progress ?? 0
        const ink = progress < cutoff ? before : after
        if (scope.getAttribute(INK_ATTRIBUTE) !== ink) {
          scope.setAttribute(INK_ATTRIBUTE, ink)
        }
        if (ink !== after) {
          frames.set(scope, window.requestAnimationFrame(waitForContrast))
        }
      }
      waitForContrast()
    }

    const events = ['transitionrun', 'transitionend', 'transitioncancel'] as const
    events.forEach((name) => root.addEventListener(name, sync))
    return () => {
      events.forEach((name) => root.removeEventListener(name, sync))
      frames.forEach((frame) => window.cancelAnimationFrame(frame))
      root.querySelectorAll(`[${INK_ATTRIBUTE}]`).forEach((scope) => {
        scope.removeAttribute(INK_ATTRIBUTE)
      })
    }
  }, [])
}
