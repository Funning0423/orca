import { APP_RAIL_WIDTH } from '@/components/app-rail/app-rail-layout'
import type { SidebarMorphTrack } from './sidebar-morph-dom'

const clamp = (value: number): number => Math.max(0, Math.min(1, value))
const smoothstep = (value: number): number => {
  const t = clamp(value)
  return t * t * (3 - 2 * t)
}

// The common shell easing reaches 0.26 at 30% of opening and 0.625 at 60%.
export const RAIL_PACKED_OFFSET = 0.26
const ROLL_OUT_START = 0.625
const CAP_EXIT = 0.7
export const railMorphOffsets = [
  ...Array.from({ length: 19 }, (_, i) => (i + 1) / 20),
  RAIL_PACKED_OFFSET,
  ROLL_OUT_START
].sort((a, b) => a - b)

export const railWidthProgress = (open: number): number =>
  smoothstep((open - RAIL_PACKED_OFFSET) / (1 - RAIL_PACKED_OFFSET))

export const railGrowth = (open: number): number => smoothstep(1 - open / RAIL_PACKED_OFFSET)

export function measureSearchRailMorph(
  column: HTMLElement,
  shell: HTMLElement,
  rail: HTMLElement,
  expandedWidth: number
): SidebarMorphTrack[] {
  const search = column.querySelector<HTMLElement>(
    '[data-sidebar-controls-row] [data-sidebar-search-trigger]'
  )
  const toggle = column.querySelector<HTMLElement>(
    '[data-sidebar-controls-row] [data-sidebar-collapse]'
  )
  const cap = rail.querySelector<HTMLElement>('[data-app-rail-item="workspaces"] [data-rail-face]')
  const controls = search?.parentElement
  const travel = expandedWidth - APP_RAIL_WIDTH
  if (!search || !toggle || !cap || !controls || travel <= 0) {
    return []
  }
  const size = toggle.offsetWidth
  const gap = Number.parseFloat(
    getComputedStyle(column).getPropertyValue('--orca-pill-control-gap')
  )
  const railBox = rail.getBoundingClientRect()
  const row = controls.getBoundingClientRect()
  const closedRight = row.right - (shell.offsetWidth - APP_RAIL_WIDTH)
  const capSize = cap.offsetWidth
  const capRight = railBox.left + (railBox.width + capSize) / 2
  const openTop = (row.height - size) / 2
  const closedTop = railBox.top - row.top
  const tracks: SidebarMorphTrack[] = []
  function sample(el: Element | null, at: (p: number) => Keyframe, pseudoElement?: string): void {
    if (el) {
      const intermediate = railMorphOffsets.map((offset) => ({ offset, ...at(offset) }))
      tracks.push({ element: el, pseudoElement, closed: at(0), intermediate, open: at(1) })
    }
  }

  // Intersect the actual linearly sampled geometry so a glyph cannot appear ahead of its shell.
  function reveal(
    element: Element | null,
    extent: (p: number) => number,
    start: number,
    end: number
  ) {
    if (!element) {
      return
    }
    const stops = [0, ...railMorphOffsets, 1].map((offset) => ({ offset, size: extent(offset) }))
    const intermediate: Keyframe[] = []
    const opacity = (size: number): number => clamp((size - start) / (end - start))
    for (const [i, point] of stops.entries()) {
      const next = stops[i + 1]
      if (!next) {
        break
      }
      if (i > 0) {
        intermediate.push({ offset: point.offset, opacity: opacity(point.size) })
      }
      for (const boundary of [start, end]) {
        const t = (boundary - point.size) / (next.size - point.size)
        if (t > 0 && t < 1) {
          intermediate.push({
            offset: point.offset + t * (next.offset - point.offset),
            opacity: opacity(boundary)
          })
        }
      }
    }
    tracks.push({
      element,
      closed: { opacity: opacity(extent(0)) },
      open: { opacity: opacity(extent(1)) },
      intermediate: intermediate.sort((a, b) => Number(a.offset) - Number(b.offset))
    })
  }
  const inset = (railBox.width - capSize) / 2
  const rollout = (p: number): number => smoothstep((p - ROLL_OUT_START) / (1 - ROLL_OUT_START))
  const diameter = (p: number): number => capSize + (size - capSize) * rollout(p)
  const outerRight = (p: number): number =>
    railBox.right + (closedRight + travel - railBox.right) * railWidthProgress(p)
  const toggleRight = (p: number): number =>
    outerRight(p) - inset * (1 - smoothstep((p - ROLL_OUT_START) / (CAP_EXIT - ROLL_OUT_START)))
  const exitRight = outerRight(CAP_EXIT)
  const exitTravel = outerRight(1) - exitRight
  const width = (p: number): number => {
    const right = outerRight(p)
    return right - row.left - (size + gap) * smoothstep((right - exitRight) / exitTravel)
  }
  const capHeight = (p: number): number => railBox.width + (size - railBox.width) * rollout(p)
  const height = (p: number): number =>
    capHeight(p) + (railBox.height - railBox.width) * railGrowth(p)
  const top = (p: number): number => closedTop + (openTop - closedTop) * rollout(p)
  const corners = (p: number): string => {
    const topRadius = capHeight(p) / 2
    const bottomRadius = Math.min(width(p), height(p)) / 2
    return `${topRadius}px ${topRadius}px ${bottomRadius}px ${bottomRadius}px`
  }
  sample(search, (p) => ({
    borderRadius: corners(p),
    inlineSize: `${width(p)}px`,
    blockSize: `${height(p)}px`,
    top: `${top(p)}px`,
    '--sidebar-rail-mix': railGrowth(p)
  }))
  const plate = getComputedStyle(rail, '::after')
  if (plate.content !== 'none' && plate.content !== 'normal') {
    const insetX = Number.parseFloat(plate.left) || 0
    const insetY = Number.parseFloat(plate.top) || 0
    sample(
      rail,
      (p) => ({
        width: `${width(p) - 2 * insetX}px`,
        height: `${height(p) - 2 * insetY}px`,
        top: `${insetY + top(p) - closedTop}px`,
        clipPath: `inset(${-insetY}px ${-insetX}px round ${corners(p)})`,
        '--sidebar-rail-mix': railGrowth(p)
      }),
      '::after'
    )
  }
  sample(toggle, (p) => ({
    inlineSize: `${diameter(p)}px`,
    blockSize: `${diameter(p)}px`,
    position: 'absolute',
    left: `${toggleRight(p) - row.left - diameter(p)}px`,
    '--sidebar-rail-mix': 1 - rollout(p)
  }))
  // Once the icon changes, roll the real rail face and its paint into its resting position.
  sample(cap, (p) => ({
    translate: p === 0 ? 'none' : `${toggleRight(p) - capRight + (capSize - diameter(p)) / 2}px 0`,
    scale: p === 0 ? 'none' : String(diameter(p) / capSize)
  }))
  for (const element of [cap, toggle]) {
    const closed = { visibility: 'visible', opacity: Number(element === cap) }
    const open = { visibility: 'visible', opacity: Number(element === toggle) }
    tracks.push({
      element,
      closed,
      intermediate: [
        { ...closed, offset: RAIL_PACKED_OFFSET },
        { ...open, offset: RAIL_PACKED_OFFSET }
      ],
      open
    })
  }
  sample(search.querySelector('[data-sidebar-search-inner]'), (p) => ({
    opacity: Math.min(
      clamp((p - 0.5) / 0.1),
      clamp((toggleRight(p) - diameter(p) - row.left - 68) / 16)
    )
  }))
  // The keycaps sit inside the search edge; clear them before the rolling face crosses it.
  const shortcutClearance = (p: number): number =>
    toggleRight(p) - diameter(p) - row.left - width(p)
  reveal(search.querySelector('[data-sidebar-search-shortcut]'), shortcutClearance, gap * 0.85, gap)
  for (const button of rail.querySelectorAll<HTMLElement>(
    'button:not([data-app-rail-item="workspaces"])'
  )) {
    const face = button.querySelector<HTMLElement>('[data-rail-face]') ?? button
    const bottom = button.offsetTop + (button.offsetHeight + face.offsetHeight) / 2
    reveal(button, height, bottom - inset, bottom)
  }
  return tracks
}
