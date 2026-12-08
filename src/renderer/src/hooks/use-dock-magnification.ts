import { useCallback, useEffect, useRef } from 'react'
import {
  computeDockTargetScale,
  DEFAULT_AMPLITUDE,
  DEFAULT_INFLUENCE_RADIUS,
  fitDockClusterPrefix,
  measureDockItems,
  resolveClusterAnchor,
  resolveEntryScaleBounds,
  splitSpatialClusters,
  type DockMagnificationOptions,
  type ItemMotionState,
  type MeasuredEntry
} from './dock-magnification-geometry'
import { trackDockScroll } from './dock-magnification-scroll'
import { attachDockPointerTracker } from './dock-magnification-pointer'
import {
  clearDockStyles,
  applyDockStyles,
  clearMountedDockStyles
} from './dock-magnification-styles'

/** Open Menu Bar DockMagnification profile (DockMagnification.swift / HomeDockScript.swift). */
const DEFAULT_RESPONSE = 0.24
const DEFAULT_LIFT_PX = 4
const DEFAULT_PUSH_FACTOR = 1.05
const SETTLE_EPSILON = 0.0012
const FRAME_MS_60HZ = 1000 / 60

export { computeDockTargetScale } from './dock-magnification-geometry'

/**
 * Applies Open Menu Bar / macOS Dock hover magnification with real-time prefix-sum neighbor
 * push-apart displacement via GPU-composited CSS variables (zero React re-renders, 0% idle CPU).
 */
export function useDockMagnification<T extends HTMLElement>(
  options: DockMagnificationOptions = {},
  ref?: React.RefObject<T | null>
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
    edgeInsetPx,
    crossEdgeInsetPx,
    crossOrigin = 'center',
    freezeOnPress = false,
    pauseStationaryHoverOnScroll = false,
    enabled = true,
    wholeItemInfluence = false,
    axisOnly = false,
    fitViewport = false
  } = options
  const clusterGap = clusterGapPx ?? influenceRadius * 0.65

  const internalRef = useRef<T | null>(null)
  const containerRef = ref ?? internalRef
  const pointerPosRef = useRef<number | null>(null)
  const statesRef = useRef(new WeakMap<HTMLElement, ItemMotionState>())
  const measuredRef = useRef<MeasuredEntry[] | null>(null)
  const frameRef = useRef<number | null>(null)
  const lastTimestampRef = useRef<number | null>(null)

  const step = useCallback(
    function runFrame(timestamp: number, container: T): void {
      frameRef.current = null
      const prevTs = lastTimestampRef.current
      lastTimestampRef.current = timestamp
      const dtMs = prevTs === null ? FRAME_MS_60HZ : Math.min(48, Math.max(4, timestamp - prevTs))
      // Normalize smoothing across 60Hz and 120Hz ProMotion displays.
      const stepFactor = 1 - (1 - response) ** (dtMs / FRAME_MS_60HZ)

      const pointerPos = pointerPosRef.current
      const states = statesRef.current
      const packViewport = fitViewport === 'cluster'
      const crossBounds =
        crossEdgeInsetPx !== undefined
          ? { insetPx: crossEdgeInsetPx, origin: crossOrigin, liftPx }
          : undefined
      const remeasure = (): MeasuredEntry[] =>
        measureDockItems(
          container,
          itemSelector,
          axis,
          states,
          edgeInsetPx,
          packViewport,
          crossBounds
        )
      if (!measuredRef.current || measuredRef.current.some((entry) => !entry.item.isConnected)) {
        measuredRef.current = remeasure()
      }
      const activeEntries = measuredRef.current
      const clusters = splitSpatialClusters(activeEntries, clusterGap, packViewport)
      let needsMoreFrames = false
      const paintOptions = { axis, axisOnly, amplitude, liftPx }

      clusters.forEach((cluster, clusterIndex) => {
        const growths: number[] = []
        const nextScales: number[] = []
        const inwardFits: boolean[] = []
        let totalGrowth = 0

        for (const entry of cluster) {
          const distance =
            pointerPos === null
              ? Infinity
              : Math.max(
                  0,
                  Math.abs(pointerPos - entry.restingCenter) -
                    (wholeItemInfluence ? entry.baseSize / 2 : 0)
                )
          const preferredScale =
            pointerPos !== null && !entry.disabled
              ? computeDockTargetScale(distance, amplitude, influenceRadius)
              : 1
          const { room, fitsViewport } = resolveEntryScaleBounds(entry, fitViewport)
          const target = Math.min(preferredScale, room)
          const current = states.get(entry.item)?.scale ?? 1
          let next = Math.min(room, current + (target - current) * stepFactor)
          if (Math.abs(target - next) <= SETTLE_EPSILON) {
            next = target
          } else {
            needsMoreFrames = true
          }
          nextScales.push(next)
          inwardFits.push(Boolean(fitsViewport))
          const growth = entry.baseSize * Math.max(0, next - 1) * pushFactor
          growths.push(growth)
          totalGrowth += growth
        }

        const clusterAnchor = resolveClusterAnchor(anchor, clusterIndex, clusters.length)
        let prefix =
          clusterAnchor === 'start' ? 0 : clusterAnchor === 'end' ? -totalGrowth : -totalGrowth / 2

        if (packViewport) {
          prefix = fitDockClusterPrefix(cluster, growths, prefix, totalGrowth)
        }

        for (let i = 0; i < cluster.length; i++) {
          const entry = cluster[i]
          const next = nextScales[i]
          const growth = growths[i]
          const idealShift = prefix + growth / 2
          prefix += growth
          const halfSize = (entry.baseSize * next) / 2
          let shift = idealShift
          if (entry.edges && !packViewport) {
            const start = entry.edges.start - entry.restingCenter + halfSize
            const end = entry.edges.end - entry.restingCenter - halfSize
            shift = inwardFits[i]
              ? Math.max(start, Math.min(idealShift, end))
              : Math.max(Math.min(0, start), Math.min(idealShift, Math.max(0, end)))
          }

          const previous = states.get(entry.item)
          if (next === 1 && Math.abs(shift) <= 0.05) {
            if (previous) {
              states.delete(entry.item)
              clearDockStyles(entry.item, axisOnly)
            }
            continue
          }
          if (previous?.scale === next && previous.shift === shift) {
            continue
          }

          const motion = { scale: next, shift }
          states.set(entry.item, motion)
          applyDockStyles(entry.item, motion, paintOptions)
        }
      })

      if (needsMoreFrames) {
        frameRef.current = window.requestAnimationFrame((time) => runFrame(time, container))
      } else {
        lastTimestampRef.current = null
      }
    },
    [
      amplitude,
      anchor,
      axis,
      axisOnly,
      clusterGap,
      crossEdgeInsetPx,
      crossOrigin,
      edgeInsetPx,
      fitViewport,
      influenceRadius,
      itemSelector,
      liftPx,
      pushFactor,
      response,
      wholeItemInfluence
    ]
  )

  useEffect(() => {
    const container = containerRef.current
    if (!container || !enabled) {
      return
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const scheduleFrame = (): void => {
      if (frameRef.current === null && !reduced.matches) {
        frameRef.current = window.requestAnimationFrame((time) => step(time, container))
      }
    }
    const invalidate = (): void => {
      measuredRef.current = null
      if (pointerPosRef.current !== null) {
        scheduleFrame()
      }
    }
    const clearMotion = (): void => {
      pointerPosRef.current = null
      measuredRef.current = null
      lastTimestampRef.current = null
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
      clearMountedDockStyles(container, itemSelector, statesRef.current, axisOnly)
    }

    const scrolling = trackDockScroll(container, {
      pauseStationaryHover: pauseStationaryHoverOnScroll,
      getPosition: () => pointerPosRef.current,
      clearMotion,
      resumeMotion: (position) => {
        pointerPosRef.current = position
        invalidate()
      },
      invalidate
    })
    const pointerTracker = attachDockPointerTracker({
      container,
      axis,
      axisOnly,
      amplitude,
      liftPx,
      reduced,
      hasActivePointer: () => pointerPosRef.current !== null || scrolling.isParked(),
      onActivePos: (pos, enteredFresh) => {
        if (enteredFresh || scrolling.isParked()) {
          measuredRef.current = null
        }
        scrolling.pointerMoved()
        pointerPosRef.current = pos
        scheduleFrame()
      },
      onLeaveEnvelope: () => {
        scrolling.clear()
        pointerPosRef.current = null
        scheduleFrame()
      }
    })

    const onReset = (): void => {
      scrolling.clear()
      pointerTracker.stopWindowTracking()
      clearMotion()
    }

    const onPointerDown = (): void => {
      scrolling.clear()
      pointerTracker.stopWindowTracking()
      if (!freezeOnPress) {
        onReset()
        return
      }
      // Keep the pressed button in place through pointerup, including while a frame is settling.
      pointerPosRef.current = null
      lastTimestampRef.current = null
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
    }

    const onVisibilityChange = (): void => {
      if (document.hidden) {
        onReset()
      }
    }

    container.addEventListener('pointercancel', onReset, { passive: true })
    if (edgeInsetPx !== undefined || freezeOnPress) {
      container.addEventListener('pointerdown', onPointerDown, { passive: true })
    }
    reduced.addEventListener('change', onReset)
    window.addEventListener('blur', onReset)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      pointerTracker.dispose()
      container.removeEventListener('pointercancel', onReset)
      container.removeEventListener('pointerdown', onPointerDown)
      scrolling.dispose()
      reduced.removeEventListener('change', onReset)
      window.removeEventListener('blur', onReset)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      onReset()
    }
  }, [
    amplitude,
    axis,
    axisOnly,
    containerRef,
    edgeInsetPx,
    enabled,
    freezeOnPress,
    itemSelector,
    liftPx,
    pauseStationaryHoverOnScroll,
    step
  ])

  return containerRef
}
