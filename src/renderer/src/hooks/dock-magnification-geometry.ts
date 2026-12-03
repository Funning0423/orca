export type DockMagnificationAxis = 'x' | 'y'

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
  freezeOnPress?: boolean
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
  scrollerWidth?: number
}

export function measureDockItems(
  container: HTMLElement,
  itemSelector: string,
  axis: DockMagnificationAxis,
  states: WeakMap<HTMLElement, ItemMotionState>,
  edgeInsetPx: number | undefined,
  measureTabStrip = false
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
      item.matches(':has(> button:disabled, > [aria-disabled="true"])')
    let edges: MeasuredEntry['edges']
    let scrollerWidth: number | undefined
    if (edgeInsetPx !== undefined) {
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
      edges = {
        start: (axis === 'x' ? clip.left : clip.top) + edgeInsetPx,
        end: (axis === 'x' ? clip.right : clip.bottom) - edgeInsetPx
      }
    }
    entries.push({ item, disabled, baseSize, restingCenter, edges, scrollerWidth })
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

  // In a scrolling strip, protect the hovered tab and let neighbors clip at the scroll edges.
  const peak = growths.indexOf(Math.max(...growths))
  const tab = cluster[peak]
  const before = growths.slice(0, peak).reduce((sum, growth) => sum + growth, 0)
  const left = tab.restingCenter - tab.baseSize / 2 + before
  const right = left + tab.baseSize + growths[peak]
  return Math.max(edges.start - left, Math.min(prefix, edges.end - right))
}
