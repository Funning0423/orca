import {
  computeDockTargetScale,
  fitDockClusterPrefix,
  resolveClusterAnchor,
  resolveEntryScaleBounds,
  splitSpatialClusters,
  type DockMagnificationAnchor,
  type DockMagnificationAxis,
  type ItemMotionState,
  type MeasuredEntry
} from './dock-magnification-geometry'
import { applyDockStyles, clearDockStyles } from './dock-magnification-styles'

const SETTLE_EPSILON = 0.0012

export type DockFrameParams = {
  scaleAtDistance?: typeof computeDockTargetScale
  activeEntries: MeasuredEntry[]
  pointerPos: number | null
  states: WeakMap<HTMLElement, ItemMotionState>
  stepFactor: number
  amplitude: number
  influenceRadius: number
  clusterGap: number
  liftPx: number
  pushFactor: number
  axis: DockMagnificationAxis
  anchor: DockMagnificationAnchor
  axisOnly: boolean
  wholeItemInfluence: boolean
  fitViewport: boolean | 'cluster'
}

export function stepDockClusters(params: DockFrameParams): boolean {
  const {
    scaleAtDistance = computeDockTargetScale,
    activeEntries,
    pointerPos,
    states,
    stepFactor,
    amplitude,
    influenceRadius,
    clusterGap,
    liftPx,
    pushFactor,
    axis,
    anchor,
    axisOnly,
    wholeItemInfluence,
    fitViewport
  } = params
  const packViewport = fitViewport === 'cluster'
  const clusters = splitSpatialClusters(activeEntries, clusterGap, packViewport)
  const paintOptions = { axis, axisOnly, amplitude, liftPx }
  let needsMoreFrames = false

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
          ? scaleAtDistance(distance, amplitude, influenceRadius)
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

  return needsMoreFrames
}
