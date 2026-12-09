import type { MeasuredEntry, ItemMotionState } from '@/hooks/dock-magnification-geometry'

// The painting layer has 8px bleed. Slot centers and popper anchors stay in layout coordinates.
export function paintRailEnvelope(
  container: HTMLElement,
  entries: MeasuredEntry[],
  states: WeakMap<HTMLElement, ItemMotionState>
) {
  const rim = container.querySelector('[data-rail-rim] path')
  if (!rim) {
    return
  }
  const first = entries[0]
  if (!first || !entries.some(({ item }) => states.has(item))) {
    container.style.removeProperty('--rail-clip')
    rim.removeAttribute('d')
    return
  }
  const cx = 24
  const points = entries.map(({ item, restingCenter, baseSize }) => {
    const state = states.get(item)
    return {
      y: cx + restingCenter - first.restingCenter + (state?.shift ?? 0),
      r: 16 + (baseSize * ((state?.scale ?? 1) - 1)) / 2
    }
  })
  const top = points[0]
  const bottom = points.at(-1)!
  const path = [`M ${cx - top.r} ${top.y} a ${top.r} ${top.r} 0 0 1 ${2 * top.r} 0`]
  const side = (from: typeof top, to: typeof top, sign: number) => {
    const middle = (from.y + to.y) / 2
    path.push(
      `C ${cx + sign * from.r} ${middle} ${cx + sign * to.r} ${middle} ${cx + sign * to.r} ${to.y}`
    )
  }
  for (let i = 1; i < points.length; i++) {
    side(points[i - 1], points[i], 1)
  }
  path.push(`a ${bottom.r} ${bottom.r} 0 0 1 ${-2 * bottom.r} 0`)
  for (let i = points.length - 1; i > 0; i--) {
    side(points[i], points[i - 1], -1)
  }
  path.push('Z')
  const d = path.join(' ')
  container.style.setProperty('--rail-clip', `path("${d}")`)
  rim.setAttribute('d', d)
}
