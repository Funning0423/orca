export type DockMagnificationAxis = 'x' | 'y'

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
    if (baseSize <= 0) {
      continue
    }
    const rect = item.getBoundingClientRect()
    const appliedShift = states.get(item)?.shift ?? 0
    // Remove the current translation so the pointer always sees resting centers.
    const restingCenter =
      axis === 'x'
        ? rect.left + rect.width / 2 - appliedShift
        : rect.top + rect.height / 2 - appliedShift
    const disabled = item.closest('button:disabled, [aria-disabled="true"], [inert]') !== null
    let edges: MeasuredEntry['edges']
    if (edgeInsetPx !== undefined) {
      const viewport = item.closest('[data-tab-strip-scroller], [data-tab-dock]') ?? container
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
