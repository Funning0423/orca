export type DockMagnificationAxis = 'x' | 'y'

export type DockMagnificationAnchor = 'auto' | 'center' | 'start' | 'end'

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
}

export function measureDockItems(
  container: HTMLElement,
  itemSelector: string,
  axis: DockMagnificationAxis,
  states: WeakMap<HTMLElement, ItemMotionState>,
  edgeInsetPx: number | undefined
): MeasuredEntry[] {
  const entries: MeasuredEntry[] = []
  const clips = new Map<Element, DOMRect>()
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
    if (edgeInsetPx !== undefined) {
      const viewport =
        item.closest(
          '[data-tab-strip-scroller], [data-tab-dock], [data-worktree-sidebar], [data-bot-sidebar-list]'
        ) ?? container
      let clip = clips.get(viewport)
      if (!clip) {
        clip = viewport.getBoundingClientRect()
        clips.set(viewport, clip)
      }
      edges = {
        start: (axis === 'x' ? clip.left : clip.top) + edgeInsetPx,
        end: (axis === 'x' ? clip.right : clip.bottom) - edgeInsetPx
      }
    }
    entries.push({ item, disabled, baseSize, restingCenter, edges })
  }
  return entries
}

export function splitSpatialClusters(
  entries: MeasuredEntry[],
  gapThreshold: number
): MeasuredEntry[][] {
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
