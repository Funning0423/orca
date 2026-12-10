import type { MeasuredEntry, ItemMotionState } from '@/hooks/dock-magnification-geometry'

export const RAIL_WAVE_RADIUS = 104
const MAX_BULGE = 4.8
// The static slot ends at the resting rim; reserve the protrusion plus 8px of clearance.
export const RAIL_MENU_SIDE_OFFSET = Math.ceil(8 + MAX_BULGE)

const waves = new WeakMap<HTMLElement, { focus: number; strength: number }>()

function wave(distance: number, radius: number): number {
  const u = distance / radius
  return Math.max(0, 1 - u * u) ** 3
}

export function railScaleAtDistance(
  distance: number,
  amplitude = 0.27,
  radius = RAIL_WAVE_RADIUS
): number {
  return 1 + amplitude * wave(distance, radius)
}

export function paintRailEnvelope(
  container: HTMLElement,
  entries: MeasuredEntry[],
  states: WeakMap<HTMLElement, ItemMotionState>,
  pointer: number | null,
  step: number
): void {
  const paths = container.querySelectorAll('[data-rail-rim] path')
  if (paths.length === 0) {
    return
  }
  const first = entries[0]
  if (
    container.closest('[data-sidebar-animating]') ||
    !first ||
    !entries.some(({ item }) => states.has(item))
  ) {
    if (container.hasAttribute('data-rail-wave')) {
      container.style.removeProperty('--rail-clip')
      container.removeAttribute('data-rail-wave')
      for (const p of paths) {
        p.removeAttribute('d')
      }
      for (const { item } of entries) {
        item.style.removeProperty('--dock-x')
      }
    }
    waves.delete(container)
    return
  }

  const width = container.clientWidth
  const firstCenter = 24 + width / 2
  const last = entries.at(-1) ?? first
  const localCenter = (entry: MeasuredEntry) =>
    firstCenter + entry.restingCenter - first.restingCenter + (states.get(entry.item)?.shift ?? 0)
  const top = localCenter(first)
  const bottom = localCenter(last)
  const previous = waves.get(container)
  const targetFocus =
    pointer === null
      ? (previous?.focus ?? top)
      : Math.max(top, Math.min(bottom, firstCenter + pointer - first.restingCenter))
  const focus =
    (previous?.focus ?? targetFocus) + (targetFocus - (previous?.focus ?? targetFocus)) * step
  const strength =
    (previous?.strength ?? 0) + (Number(pointer !== null) - (previous?.strength ?? 0)) * step
  waves.set(container, { focus, strength })
  const height = MAX_BULGE * strength
  const bulge = (y: number) => height * wave(y - focus, RAIL_WAVE_RADIUS)
  const right = (y: number) => 8 + width + bulge(y)
  const slope = (y: number) => {
    const u = (y - focus) / RAIL_WAVE_RADIUS
    return (-6 * height * u * Math.max(0, 1 - u * u) ** 2) / RAIL_WAVE_RADIUS
  }
  for (const entry of entries) {
    entry.item.style.setProperty('--dock-x', `${(bulge(localCenter(entry)) / 2).toFixed(3)}px`)
  }

  // Tangent handles connect each cap to the wave; the outside wall stays at x=8.
  const left = 8
  const k = 0.55228475
  const cap = (y: number, sign: number): string => {
    const edge = right(y)
    const radius = (edge - left) / 2
    const mid = left + radius
    return sign < 0
      ? `C ${left} ${y - k * radius} ${mid - k * radius} ${y - radius} ${mid} ${y - radius} C ${mid + k * radius} ${y - radius} ${edge - k * radius * slope(y)} ${y - k * radius} ${edge} ${y}`
      : `C ${edge + k * radius * slope(y)} ${y + k * radius} ${mid + k * radius} ${y + radius} ${mid} ${y + radius} C ${mid - k * radius} ${y + radius} ${left} ${y + k * radius} ${left} ${y}`
  }
  const path = [`M ${left} ${top}`, cap(top, -1)]
  for (let y = top; y < bottom; y += 8) {
    const next = Math.min(y + 8, bottom)
    const h = (next - y) / 3
    path.push(
      `C ${right(y) + h * slope(y)} ${y + h} ${right(next) - h * slope(next)} ${next - h} ${right(next)} ${next}`
    )
  }
  path.push(cap(bottom, 1), 'Z')
  const d = path.join(' ')
  container.style.setProperty('--rail-clip', `path("${d}")`)
  container.setAttribute('data-rail-wave', '')
  for (const p of paths) {
    p.setAttribute('d', d)
  }
}
