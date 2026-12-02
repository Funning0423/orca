import { useCallback, useEffect, useRef } from 'react'
import {
  measureDockItems,
  type DockMagnificationAxis,
  type ItemMotionState,
  type MeasuredEntry
} from './dock-magnification-geometry'

/** Open Menu Bar DockMagnification profile (DockMagnification.swift / HomeDockScript.swift). */
const DEFAULT_AMPLITUDE = 0.62
const DEFAULT_INFLUENCE_RADIUS = 108
const DEFAULT_RESPONSE = 0.24
const DEFAULT_LIFT_PX = 4
const DEFAULT_PUSH_FACTOR = 1.05
const SETTLE_EPSILON = 0.0012
const FRAME_MS_60HZ = 1000 / 60

export type DockMagnificationAnchor = 'auto' | 'center' | 'start' | 'end'

export type DockMagnificationOptions = {
  amplitude?: number
  influenceRadius?: number
  clusterGapPx?: number
  response?: number
  liftPx?: number
  pushFactor?: number
  axis?: DockMagnificationAxis
  anchor?: DockMagnificationAnchor
  itemSelector?: string
  edgeInsetPx?: number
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

function clearDockStyles(item: HTMLElement): void {
  item.style.removeProperty('--dock-scale')
  item.style.removeProperty('--dock-x')
  item.style.removeProperty('--dock-y')
  item.style.removeProperty('--dock-lift')
  item.style.removeProperty('--dock-z')
}

function splitSpatialClusters(entries: MeasuredEntry[], gapThreshold: number): MeasuredEntry[][] {
  if (entries.length <= 1) {
    return entries.length === 1 ? [entries] : []
  }
  const clusters: MeasuredEntry[][] = [[entries[0]]]
  for (let i = 1; i < entries.length; i++) {
    const prev = entries[i - 1]
    const curr = entries[i]
    const edgeGap = curr.restingCenter - prev.restingCenter - (prev.baseSize + curr.baseSize) / 2
    if (edgeGap > gapThreshold) {
      clusters.push([curr])
    } else {
      clusters.at(-1)?.push(curr)
    }
  }
  return clusters
}

function resolveClusterAnchor(
  anchor: DockMagnificationAnchor,
  clusterIndex: number,
  clusterCount: number
): 'center' | 'start' | 'end' {
  if (anchor !== 'auto') {
    return anchor
  }
  if (clusterCount <= 1) {
    return 'center'
  }
  if (clusterIndex === 0) {
    return 'start'
  }
  if (clusterIndex === clusterCount - 1) {
    return 'end'
  }
  return 'center'
}

/**
 * Applies Open Menu Bar / macOS Dock hover magnification with real-time prefix-sum neighbor
 * push-apart displacement via GPU-composited CSS variables (zero React re-renders, 0% idle CPU).
 */
export function useDockMagnification<T extends HTMLElement>(
  options: DockMagnificationOptions = {}
): React.RefObject<T | null> {
  const {
    amplitude = DEFAULT_AMPLITUDE,
    influenceRadius = DEFAULT_INFLUENCE_RADIUS,
    clusterGapPx,
    response = DEFAULT_RESPONSE,
    liftPx = DEFAULT_LIFT_PX,
    pushFactor = DEFAULT_PUSH_FACTOR,
    axis = 'x',
    anchor = 'auto',
    itemSelector = '[data-dock-magnify-item]',
    edgeInsetPx
  } = options
  const clusterGap = clusterGapPx ?? influenceRadius * 0.65

  const containerRef = useRef<T | null>(null)
  const pointerPosRef = useRef<number | null>(null)
  const statesRef = useRef(new WeakMap<HTMLElement, ItemMotionState>())
  const measuredRef = useRef<MeasuredEntry[] | null>(null)
  const frameRef = useRef<number | null>(null)
  const lastTimestampRef = useRef<number | null>(null)

  const step = useCallback(
    function runFrame(timestamp: number): void {
      frameRef.current = null
      const container = containerRef.current
      if (!container) {
        lastTimestampRef.current = null
        return
      }
      const prevTs = lastTimestampRef.current
      lastTimestampRef.current = timestamp
      const dtMs = prevTs === null ? FRAME_MS_60HZ : Math.min(48, Math.max(4, timestamp - prevTs))
      // Normalize smoothing across 60Hz and 120Hz ProMotion displays.
      const stepFactor = 1 - (1 - response) ** (dtMs / FRAME_MS_60HZ)

      const pointerPos = pointerPosRef.current
      const states = statesRef.current
      if (!measuredRef.current) {
        measuredRef.current = measureDockItems(container, itemSelector, axis, states, edgeInsetPx)
      }

      const entries = measuredRef.current
      const clusters = splitSpatialClusters(entries, clusterGap)
      let needsMoreFrames = false

      clusters.forEach((cluster, clusterIndex) => {
        const growths: number[] = []
        const nextScales: number[] = []
        let totalGrowth = 0

        for (const entry of cluster) {
          const preferredScale =
            pointerPos !== null && !entry.disabled
              ? computeDockTargetScale(pointerPos - entry.restingCenter, amplitude, influenceRadius)
              : 1
          const room = entry.edges
            ? Math.max(
                1,
                (2 *
                  Math.min(
                    entry.restingCenter - entry.edges.start,
                    entry.edges.end - entry.restingCenter
                  )) /
                  entry.baseSize
              )
            : Infinity
          const target = Math.min(preferredScale, room)
          const current = states.get(entry.item)?.scale ?? 1
          let next = Math.min(room, current + (target - current) * stepFactor)
          if (Math.abs(target - next) <= SETTLE_EPSILON) {
            next = target
          } else {
            needsMoreFrames = true
          }
          nextScales.push(next)
          const growth = entry.baseSize * Math.max(0, next - 1) * pushFactor
          growths.push(growth)
          totalGrowth += growth
        }

        const clusterAnchor = resolveClusterAnchor(anchor, clusterIndex, clusters.length)
        let prefix =
          clusterAnchor === 'start' ? 0 : clusterAnchor === 'end' ? -totalGrowth : -totalGrowth / 2

        for (let i = 0; i < cluster.length; i++) {
          const entry = cluster[i]
          const next = nextScales[i]
          const growth = growths[i]
          const idealShift = prefix + growth / 2
          prefix += growth
          const halfSize = (entry.baseSize * next) / 2
          const shift = entry.edges
            ? Math.max(
                Math.min(0, entry.edges.start - entry.restingCenter + halfSize),
                Math.min(idealShift, Math.max(0, entry.edges.end - entry.restingCenter - halfSize))
              )
            : idealShift

          if (next === 1 && Math.abs(shift) <= 0.05) {
            states.delete(entry.item)
            clearDockStyles(entry.item)
            continue
          }

          states.set(entry.item, { scale: next, shift })
          const normalized = amplitude > 0 ? Math.max(0, (next - 1) / amplitude) : 0
          const shiftPx = `${shift.toFixed(2)}px`
          entry.item.style.setProperty('--dock-scale', next.toFixed(4))
          if (axis === 'x') {
            entry.item.style.setProperty('--dock-x', shiftPx)
            entry.item.style.setProperty('--dock-y', '0px')
            entry.item.style.setProperty('--dock-lift', `${(-liftPx * normalized).toFixed(2)}px`)
          } else {
            entry.item.style.setProperty('--dock-x', `${(liftPx * 0.65 * normalized).toFixed(2)}px`)
            entry.item.style.setProperty('--dock-y', shiftPx)
            entry.item.style.setProperty('--dock-lift', '0px')
          }
          entry.item.style.setProperty('--dock-z', String(Math.round(normalized * 20)))
        }
      })

      if (needsMoreFrames) {
        frameRef.current = window.requestAnimationFrame(runFrame)
      } else {
        lastTimestampRef.current = null
      }
    },
    [
      amplitude,
      anchor,
      axis,
      clusterGap,
      edgeInsetPx,
      influenceRadius,
      itemSelector,
      liftPx,
      pushFactor,
      response
    ]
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

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const invalidate = (): void => {
      measuredRef.current = null
      if (pointerPosRef.current !== null) {
        scheduleFrame()
      }
    }
    const onPointerMove = (event: PointerEvent): void => {
      if (event.pointerType === 'touch' || reduced.matches || event.buttons !== 0) {
        return
      }
      pointerPosRef.current = axis === 'x' ? event.clientX : event.clientY
      invalidate()
    }

    const onPointerLeave = (): void => {
      pointerPosRef.current = null
      scheduleFrame()
    }

    const onReset = (): void => {
      pointerPosRef.current = null
      measuredRef.current = null
      lastTimestampRef.current = null
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
      const items = container.querySelectorAll<HTMLElement>(itemSelector)
      for (const item of items) {
        statesRef.current.delete(item)
        clearDockStyles(item)
      }
    }

    const onVisibilityChange = (): void => {
      if (document.hidden) {
        onReset()
      }
    }

    container.addEventListener('pointermove', onPointerMove, { passive: true })
    container.addEventListener('pointerenter', onPointerMove, { passive: true })
    container.addEventListener('pointerleave', onPointerLeave, { passive: true })
    container.addEventListener('pointercancel', onReset, { passive: true })
    if (edgeInsetPx !== undefined) {
      container.addEventListener('pointerdown', onReset, { passive: true })
    }
    container.addEventListener('scroll', invalidate, { capture: true, passive: true })
    const observer = new ResizeObserver(invalidate)
    observer.observe(container)
    reduced.addEventListener('change', onReset)
    window.addEventListener('blur', onReset)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      container.removeEventListener('pointermove', onPointerMove)
      container.removeEventListener('pointerenter', onPointerMove)
      container.removeEventListener('pointerleave', onPointerLeave)
      container.removeEventListener('pointercancel', onReset)
      container.removeEventListener('pointerdown', onReset)
      container.removeEventListener('scroll', invalidate, true)
      observer.disconnect()
      reduced.removeEventListener('change', onReset)
      window.removeEventListener('blur', onReset)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      onReset()
    }
  }, [axis, edgeInsetPx, itemSelector, scheduleFrame])

  return containerRef
}
