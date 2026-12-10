import type { DockMagnificationOptions } from './dock-magnification-geometry'

/** Paint the rim outside the stationary hit slots, including while a menu owns focus. */
export const paintPillTrackEnvelope: NonNullable<DockMagnificationOptions['paintEnvelope']> = (
  container,
  entries,
  states
) => {
  const track = container.matches('[data-pill-envelope]')
    ? container
    : container.querySelector<HTMLElement>(
        '[data-pill-envelope], [data-tab-pill-track], [data-right-sidebar-pill-track]'
      )
  if (!track) {
    return
  }
  const bounds = track.getBoundingClientRect()
  const width = bounds.width
  const radius = Math.min(width, bounds.height) / 2
  if (!radius) {
    return
  }
  let strength = 0
  let center = 0
  let weight = 0
  for (const { item, restingCenter } of entries) {
    const growth = (states.get(item)?.scale ?? 1) - 1
    if (growth <= 0 || !track.contains(item)) {
      continue
    }
    weight += growth
    center += (restingCenter - bounds.left) * growth
    strength = Math.max(strength, growth)
  }
  if (!weight) {
    track.style.removeProperty('--pill-envelope')
    return
  }
  const x = Math.max(radius, Math.min(width - radius, center / weight))
  const lift = Math.min(2, 18 * strength)
  const left = Math.max(radius, x - 50)
  const right = Math.min(width - radius, x + 50)
  const h = bounds.height
  // The paint layer has a two-pixel vertical bleed; its hit box stays at rest.
  const edge = (y: number, delta: number) =>
    `L ${left} ${y} C ${(left + x) / 2} ${y} ${(left + x) / 2} ${y + delta} ${x} ${y + delta} S ${(right + x) / 2} ${y} ${right} ${y}`
  const path = `M ${radius} 2 ${edge(2, -lift)} H ${width - radius} a ${radius} ${radius} 0 0 1 0 ${h} H ${right} C ${(right + x) / 2} ${h + 2} ${(right + x) / 2} ${h + 2 + lift} ${x} ${h + 2 + lift} S ${(left + x) / 2} ${h + 2} ${left} ${h + 2} H ${radius} a ${radius} ${radius} 0 0 1 0 ${-h} Z`
  track.style.setProperty('--pill-envelope', `path("${path}")`)
}
