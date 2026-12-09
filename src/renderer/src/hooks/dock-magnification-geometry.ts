export const DEFAULT_AMPLITUDE = 0.62
export const DEFAULT_INFLUENCE_RADIUS = 108

export function computeDockTargetScale(
  distancePx: number,
  amplitude = DEFAULT_AMPLITUDE,
  influenceRadius = DEFAULT_INFLUENCE_RADIUS
): number {
  const influence = Math.max(0, 1 - Math.abs(distancePx) / influenceRadius)
  return 1 + amplitude * influence * influence
}

export type DockMagnificationAxis = 'x' | 'y'

export type DockMagnificationAnchor = 'auto' | 'center' | 'start' | 'end'

export type DockMagnificationOptions = {
  paintEnvelope?: (
    container: HTMLElement,
    entries: MeasuredEntry[],
    states: WeakMap<HTMLElement, ItemMotionState>,
    pointerPos: number | null,
    stepFactor: number
  ) => void
  scaleAtDistance?: typeof computeDockTargetScale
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
  /** Clamps magnification along the cross axis so items never overflow their module's height/width. */
  crossEdgeInsetPx?: number
  crossOrigin?: 'center' | 'end'
  freezeOnPress?: boolean
  pauseStationaryHoverOnScroll?: boolean
  enabled?: boolean
  wholeItemInfluence?: boolean
  axisOnly?: boolean
  fitViewport?: boolean | 'cluster'
}

export type ItemMotionState = {
  scale: number
  shift: number
}

export type MeasuredEntry = {
  item: HTMLElement
  disabled: boolean
  baseSize: number
  restingCenter: number
  edges?: { start: number; end: number }
  crossRoom?: number
  scrollerWidth?: number
}

export function measureDockItems(
  container: HTMLElement,
  itemSelector: string,
  axis: DockMagnificationAxis,
  states: WeakMap<HTMLElement, ItemMotionState>,
  edgeInsetPx: number | undefined,
  measureTabStrip = false,
  crossBounds?: { insetPx: number; origin: 'center' | 'end'; liftPx: number }
): MeasuredEntry[] {
  const entries: MeasuredEntry[] = []
  const clips = new Map<Element, DOMRect>()
  const scrollerWidths = new Map<HTMLElement, number>()
  for (const item of container.querySelectorAll<HTMLElement>(itemSelector)) {
    const baseSize = axis === 'x' ? item.offsetWidth : item.offsetHeight
    if (baseSize <= 0 || item.closest('[inert]')) {
      continue
    }
    const rect = item.getBoundingClientRect()
    const appliedShift = states.get(item)?.shift ?? 0
    // Remove the current translation so the pointer always sees resting centers.
    const restingCenter =
      axis === 'x'
        ? rect.left + rect.width / 2 - appliedShift
        : rect.top + rect.height / 2 - appliedShift
    const disabled =
      item.closest('button:disabled, [aria-disabled="true"]') !== null ||
      Array.from(item.children).some((child) =>
        child.matches('button:disabled, [aria-disabled="true"]')
      )
    let edges: MeasuredEntry['edges']
    let crossRoom: number | undefined
    let scrollerWidth: number | undefined
    if (edgeInsetPx !== undefined || crossBounds !== undefined) {
      const scroller = measureTabStrip
        ? item.closest<HTMLElement>('[data-tab-strip-scroller]')
        : null
      if (scroller) {
        scrollerWidth = scrollerWidths.get(scroller) ?? scroller.clientWidth
        scrollerWidths.set(scroller, scrollerWidth)
      }
      const dock = measureTabStrip ? item.closest('[data-tab-dock]') : null
      const viewport =
        dock ??
        item.closest(
          '[data-tab-strip-scroller], [data-tab-dock], [data-worktree-sidebar], [data-bot-sidebar-list]'
        ) ??
        container
      let clip = clips.get(viewport)
      if (!clip) {
        clip = viewport.getBoundingClientRect()
        const scroller = dock?.querySelector('[data-tab-strip-scroller]')?.getBoundingClientRect()
        if (scroller) {
          clip.width = Math.max(scroller.right - clip.left, 0)
        }
        clips.set(viewport, clip)
      }
      if (edgeInsetPx !== undefined) {
        edges = {
          start: (axis === 'x' ? clip.left : clip.top) + edgeInsetPx,
          end: (axis === 'x' ? clip.right : clip.bottom) - edgeInsetPx
        }
      }
      if (crossBounds !== undefined) {
        const crossSize = axis === 'x' ? item.offsetHeight : item.offsetWidth
        if (crossSize > 0) {
          const crossStart = (axis === 'x' ? clip.top : clip.left) + crossBounds.insetPx
          const crossEnd = (axis === 'x' ? clip.bottom : clip.right) - crossBounds.insetPx
          const crossCenter = axis === 'x' ? rect.top + rect.height / 2 : rect.left + rect.width / 2
          const available =
            crossBounds.origin === 'end'
              ? Math.max(0, crossCenter + crossSize / 2 - crossStart - crossBounds.liftPx)
              : 2 * Math.max(0, Math.min(crossCenter - crossStart, crossEnd - crossCenter))
          crossRoom = Math.max(1, available / crossSize)
        }
      }
    }
    entries.push({ item, disabled, baseSize, restingCenter, edges, crossRoom, scrollerWidth })
  }
  return entries
}

export function splitSpatialClusters(
  entries: MeasuredEntry[],
  gapThreshold: number,
  separateViewports = false
): MeasuredEntry[][] {
  if (entries.length <= 1) {
    return entries.length === 1 ? [entries] : []
  }
  const clusters: MeasuredEntry[][] = [[entries[0]]]
  for (let i = 1; i < entries.length; i++) {
    const prev = entries[i - 1]
    const curr = entries[i]
    const edgeGap = curr.restingCenter - prev.restingCenter - (prev.baseSize + curr.baseSize) / 2
    const viewportChanged =
      separateViewports &&
      (curr.edges?.start !== prev.edges?.start || curr.edges?.end !== prev.edges?.end)
    if (edgeGap > gapThreshold || viewportChanged) {
      clusters.push([curr])
    } else {
      clusters.at(-1)?.push(curr)
    }
  }
  return clusters
}

export function resolveClusterAnchor(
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

export function resolveEntryScaleBounds(
  entry: MeasuredEntry,
  fitViewport: boolean | 'cluster'
): { room: number; fitsViewport: boolean } {
  const centeredRoom = entry.edges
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
  const fitsViewport = Boolean(
    fitViewport &&
    entry.edges &&
    centeredRoom >= 1 &&
    entry.restingCenter - entry.baseSize / 2 >= entry.edges.start - 0.5 &&
    entry.restingCenter + entry.baseSize / 2 <= entry.edges.end + 0.5
  )
  const viewportRoom =
    fitsViewport && entry.edges
      ? (entry.edges.end - entry.edges.start) / entry.baseSize
      : centeredRoom
  const mainRoom =
    entry.scrollerWidth === undefined
      ? viewportRoom
      : Math.min(viewportRoom, Math.max(1, entry.scrollerWidth / entry.baseSize))
  const room = entry.crossRoom === undefined ? mainRoom : Math.min(mainRoom, entry.crossRoom)
  return { room, fitsViewport }
}

/** Clamp a strip as one row so clamping the last tab cannot push it into the preceding tab. */
export function fitDockClusterPrefix(
  cluster: MeasuredEntry[],
  growths: number[],
  prefix: number,
  totalGrowth: number
): number {
  const first = cluster[0]
  const end = cluster.at(-1)
  const edges = first?.edges
  if (!first || !end || !edges || totalGrowth <= 0) {
    return prefix
  }

  const minimum = edges.start - (first.restingCenter - first.baseSize / 2)
  const maximum = edges.end - (end.restingCenter + end.baseSize / 2) - totalGrowth
  if (minimum <= maximum) {
    return Math.max(minimum, Math.min(prefix, maximum))
  }

  // Blend per-item bounds by growth weight so crossing a peak never causes a single-frame jump.
  let weightedLower = 0
  let weightedUpper = 0
  let before = 0
  for (let i = 0; i < cluster.length; i++) {
    const entry = cluster[i]
    const growth = growths[i]
    const weight = growth / totalGrowth
    if (weight > 0) {
      const left = entry.restingCenter - entry.baseSize / 2 + before
      const right = left + entry.baseSize + growth
      weightedLower += weight * (edges.start - left)
      weightedUpper += weight * (edges.end - right)
    }
    before += growth
  }

  if (weightedLower <= weightedUpper) {
    return Math.max(weightedLower, Math.min(prefix, weightedUpper))
  }
  return (weightedLower + weightedUpper) / 2
}

export type DockEnvelopeRect = {
  left: number
  right: number
  top: number
  bottom: number
}

/** Keeps hover active across magnified item tops that protrude past the toolbar box. */
export function isPointerWithinDockEnvelope(
  clientX: number,
  clientY: number,
  rect: DockEnvelopeRect,
  {
    axis,
    axisOnly,
    maxCrossSize,
    amplitude,
    liftPx,
    padPx = 4
  }: {
    axis: DockMagnificationAxis
    axisOnly: boolean
    maxCrossSize: number
    amplitude: number
    liftPx: number
    padPx?: number
  }
): boolean {
  const protrusion = axisOnly
    ? 0
    : Math.ceil(maxCrossSize * Math.max(0, amplitude) + Math.max(0, liftPx))
  if (axis === 'x') {
    return (
      clientX >= rect.left - padPx &&
      clientX <= rect.right + padPx &&
      clientY >= rect.top - protrusion - padPx &&
      clientY <= rect.bottom + padPx
    )
  }
  return (
    clientX >= rect.left - padPx &&
    clientX <= rect.right + protrusion + padPx &&
    clientY >= rect.top - padPx &&
    clientY <= rect.bottom + padPx
  )
}
