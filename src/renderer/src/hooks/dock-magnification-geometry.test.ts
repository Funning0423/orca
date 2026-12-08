import { describe, expect, it } from 'vitest'
import {
  fitDockClusterPrefix,
  isPointerWithinDockEnvelope,
  resolveClusterAnchor,
  resolveEntryScaleBounds,
  splitSpatialClusters,
  type MeasuredEntry
} from './dock-magnification-geometry'
import { computeDockTargetScale } from './use-dock-magnification'

function makeEntry(
  restingCenter: number,
  baseSize = 34,
  edges = { start: 12, end: 248 }
): MeasuredEntry {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: geometry helpers only inspect numeric fields and never call DOM methods on item.
  const item = {} as HTMLElement
  return {
    item,
    disabled: false,
    baseSize,
    restingCenter,
    edges
  }
}

describe('dock magnification geometry', () => {
  it('keeps fitDockClusterPrefix continuous across a tight cluster peak handoff', () => {
    // 4 buttons tightly bounded at left (16..50) and right (210..244) inside edges [12, 248].
    const edges = { start: 12, end: 248 }
    const cluster = [
      makeEntry(33, 34, edges),
      makeEntry(69, 34, edges),
      makeEntry(191, 34, edges),
      makeEntry(227, 34, edges)
    ]

    let prevPrefix: number | null = null
    let maxStepDelta = 0

    for (let x = 33; x <= 69; x += 1) {
      const growths = cluster.map((entry) => {
        const scale = computeDockTargetScale(Math.abs(x - entry.restingCenter), 0.44, 88)
        return entry.baseSize * Math.max(0, scale - 1) * 1.05
      })
      const totalGrowth = growths.reduce((sum, g) => sum + g, 0)
      const prefix = fitDockClusterPrefix(cluster, growths, -totalGrowth / 2, totalGrowth)
      if (prevPrefix !== null) {
        maxStepDelta = Math.max(maxStepDelta, Math.abs(prefix - prevPrefix))
      }
      prevPrefix = prefix
    }

    // Previously jumping peak from index 0 to 1 caused a >10px single-step discontinuity.
    expect(maxStepDelta).toBeLessThan(1.5)
  })

  it('splits left and right sidebar footer pairs into independent start/end clusters without overlap or gap drop', () => {
    const edges = { start: 12, end: 248 }
    const entries = [
      makeEntry(33, 34, edges),
      makeEntry(69, 34, edges),
      makeEntry(189, 34, edges),
      makeEntry(227, 34, edges)
    ]

    const clusters = splitSpatialClusters(entries, 24, true)
    expect(clusters).toHaveLength(2)
    expect(resolveClusterAnchor('auto', 0, clusters.length)).toBe('start')
    expect(resolveClusterAnchor('auto', 1, clusters.length)).toBe('end')

    const leftCluster = clusters[0]
    let minPeakScaleAcrossGap = Infinity

    for (let x = 33; x <= 69; x += 1) {
      const scales = leftCluster.map((entry) =>
        computeDockTargetScale(Math.abs(x - entry.restingCenter), 0.44, 88)
      )
      minPeakScaleAcrossGap = Math.min(minPeakScaleAcrossGap, Math.max(...scales))

      const growths = leftCluster.map((entry, idx) => entry.baseSize * (scales[idx] - 1) * 1.05)
      const totalGrowth = growths.reduce((sum, g) => sum + g, 0)
      const prefix = fitDockClusterPrefix(leftCluster, growths, 0, totalGrowth)
      expect(prefix).toBe(0)

      const shift0 = prefix + growths[0] / 2
      const shift1 = prefix + growths[0] + growths[1] / 2
      const left0 = leftCluster[0].restingCenter + shift0 - (34 * scales[0]) / 2
      const right0 = leftCluster[0].restingCenter + shift0 + (34 * scales[0]) / 2
      const left1 = leftCluster[1].restingCenter + shift1 - (34 * scales[1]) / 2

      expect(left0).toBeGreaterThanOrEqual(edges.start)
      expect(left1).toBeGreaterThan(right0)
    }

    // Crossing the 2px gap between button 0 and button 1 must never dip back toward 1.0.
    expect(minPeakScaleAcrossGap).toBeGreaterThan(1.25)
  })

  it('retains pointer inside expanded dock envelope across protruded magnified button tops', () => {
    const toolbarRect = { left: 8, right: 252, top: 740, bottom: 782 }
    const opts = {
      axis: 'x' as const,
      axisOnly: false,
      maxCrossSize: 42,
      amplitude: 0.44,
      liftPx: 3
    }

    // 12px above toolbar top (in the 2px gap between two 1.44x magnified buttons) stays active.
    expect(isPointerWithinDockEnvelope(51, 728, toolbarRect, opts)).toBe(true)
    // Well above the magnified tops releases cleanly.
    expect(isPointerWithinDockEnvelope(51, 700, toolbarRect, opts)).toBe(false)
    // Outside horizontal bounds releases cleanly.
    expect(isPointerWithinDockEnvelope(0, 760, toolbarRect, opts)).toBe(false)
    // axisOnly docks do not protrude vertically.
    expect(isPointerWithinDockEnvelope(51, 728, toolbarRect, { ...opts, axisOnly: true })).toBe(
      false
    )
  })

  it('clamps scale to cross-axis room so top-header buttons magnify strictly within header bounds', () => {
    // 28px button centered inside a 36px header with 1px vertical inset allows at most 34/28 (~1.214x).
    const entry = {
      ...makeEntry(100, 28, { start: 4, end: 296 }),
      crossRoom: 34 / 28
    }
    const { room } = resolveEntryScaleBounds(entry, 'cluster')
    expect(room).toBeCloseTo(34 / 28, 4)
    expect(28 * room).toBeLessThanOrEqual(34.01)
  })
})
