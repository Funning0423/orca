import { useEffect } from 'react'

const INK_ATTRIBUTE = 'data-glass-palette-ink'
const TINT_SURFACE = '[data-sidebar-glass-outline], [data-app-rail-group="primary"]'
const TAB_STRIP = '[data-workspace-chrome] [data-tab-group-strip-id]'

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
      const activeTint = tint
        .getAnimations()
        .some(
          (animation) =>
            animation instanceof CSSTransition &&
            animation.transitionProperty === 'filter' &&
            animation.effect instanceof KeyframeEffect &&
            animation.effect.pseudoElement === '::after' &&
            (animation.playState === 'running' || animation.pending)
        )
      if (event.type !== 'transitionrun' && !activeTint) {
        scope.removeAttribute(INK_ATTRIBUTE)
        return
      }

      const targetIsDark = getComputedStyle(scope).getPropertyValue('--glass-shade').trim() === '1'
      const waitForContrast = (): void => {
        frames.delete(scope)
        if (!scope.isConnected || !tint.isConnected) {
          scope.removeAttribute(INK_ATTRIBUTE)
          return
        }
        const filter = getComputedStyle(tint, '::after').filter
        const shade = Number.parseFloat(filter.slice('invert('.length))
        // Cross only when the composited tint can carry the other ink polarity.
        const dark = shade >= (filter.includes('%') ? 55 : 0.55)
        const ink = dark ? 'light' : 'dark'
        if (scope.getAttribute(INK_ATTRIBUTE) !== ink) {
          scope.setAttribute(INK_ATTRIBUTE, ink)
        }
        if (dark !== targetIsDark) {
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
