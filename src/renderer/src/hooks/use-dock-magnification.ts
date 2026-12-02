import { useCallback, useEffect, useRef } from 'react'

/** Open Menu Bar DockMagnification profile tuned for desktop titlebar & toolbar icon strips. */
const DEFAULT_AMPLITUDE = 0.24
const DEFAULT_INFLUENCE_RADIUS = 92
const DEFAULT_RESPONSE = 0.24
const DEFAULT_LIFT_PX = 1.5
const SETTLE_EPSILON = 0.0015

export type DockMagnificationOptions = {
  amplitude?: number
  influenceRadius?: number
  response?: number
  liftPx?: number
  itemSelector?: string
}

export function computeDockTargetScale(
  distancePx: number,
  amplitude = DEFAULT_AMPLITUDE,
  influenceRadius = DEFAULT_INFLUENCE_RADIUS
): number {
  const influence = Math.max(0, 1 - Math.abs(distancePx) / influenceRadius)
  return 1 + amplitude * influence * influence
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * Applies macOS Dock / Open Menu Bar-style hover magnification to descendant
 * `[data-dock-magnify-item]` controls via CSS variables without React re-renders.
 */
export function useDockMagnification<T extends HTMLElement>(
  options: DockMagnificationOptions = {}
): React.RefObject<T | null> {
  const {
    amplitude = DEFAULT_AMPLITUDE,
    influenceRadius = DEFAULT_INFLUENCE_RADIUS,
    response = DEFAULT_RESPONSE,
    liftPx = DEFAULT_LIFT_PX,
    itemSelector = '[data-dock-magnify-item]'
  } = options

  const containerRef = useRef<T | null>(null)
  const pointerXRef = useRef<number | null>(null)
  const scalesRef = useRef(new WeakMap<HTMLElement, number>())
  const frameRef = useRef<number | null>(null)

  const step = useCallback(
    function runFrame(): void {
      frameRef.current = null
      const container = containerRef.current
      if (!container) {
        return
      }
      const items = container.querySelectorAll<HTMLElement>(itemSelector)
      const pointerX = pointerXRef.current
      const scales = scalesRef.current
      let needsMoreFrames = false

      for (const item of items) {
        const disabled =
          item.hasAttribute('disabled') || item.getAttribute('aria-disabled') === 'true'
        let target = 1
        if (pointerX !== null && !disabled) {
          const rect = item.getBoundingClientRect()
          if (rect.width > 0 && rect.height > 0) {
            const centerX = rect.left + rect.width / 2
            target = computeDockTargetScale(pointerX - centerX, amplitude, influenceRadius)
          }
        }

        const current = scales.get(item) ?? 1
        const next = current + (target - current) * response
        if (Math.abs(target - next) > SETTLE_EPSILON) {
          scales.set(item, next)
          needsMoreFrames = true
          const normalized = amplitude > 0 ? Math.max(0, (next - 1) / amplitude) : 0
          item.style.setProperty('--dock-scale', next.toFixed(4))
          item.style.setProperty('--dock-lift', `${(-liftPx * normalized).toFixed(2)}px`)
        } else if (target === 1) {
          scales.delete(item)
          item.style.removeProperty('--dock-scale')
          item.style.removeProperty('--dock-lift')
        } else {
          scales.set(item, target)
          const normalized = amplitude > 0 ? Math.max(0, (target - 1) / amplitude) : 0
          item.style.setProperty('--dock-scale', target.toFixed(4))
          item.style.setProperty('--dock-lift', `${(-liftPx * normalized).toFixed(2)}px`)
        }
      }

      if (needsMoreFrames) {
        frameRef.current = window.requestAnimationFrame(runFrame)
      }
    },
    [amplitude, influenceRadius, itemSelector, liftPx, response]
  )

  const scheduleFrame = useCallback(() => {
    if (frameRef.current === null && !prefersReducedMotion()) {
      frameRef.current = window.requestAnimationFrame(step)
    }
  }, [step])

  useEffect(() => {
    const container = containerRef.current
    if (!container) {
      return
    }

    const onPointerMove = (event: PointerEvent): void => {
      if (event.pointerType === 'touch' || prefersReducedMotion()) {
        return
      }
      pointerXRef.current = event.clientX
      scheduleFrame()
    }

    const onPointerLeave = (): void => {
      pointerXRef.current = null
      scheduleFrame()
    }

    container.addEventListener('pointermove', onPointerMove, { passive: true })
    container.addEventListener('pointerenter', onPointerMove, { passive: true })
    container.addEventListener('pointerleave', onPointerLeave, { passive: true })

    return () => {
      container.removeEventListener('pointermove', onPointerMove)
      container.removeEventListener('pointerenter', onPointerMove)
      container.removeEventListener('pointerleave', onPointerLeave)
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
      const items = container.querySelectorAll<HTMLElement>(itemSelector)
      for (const item of items) {
        item.style.removeProperty('--dock-scale')
        item.style.removeProperty('--dock-lift')
      }
    }
  }, [itemSelector, scheduleFrame])

  return containerRef
}
