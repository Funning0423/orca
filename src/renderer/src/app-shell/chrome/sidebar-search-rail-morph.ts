import { APP_RAIL_WIDTH } from '@/components/app-rail/app-rail-layout'
import type { SidebarMorphTrack } from './sidebar-morph-dom'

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
  const clamp = (v: number): number => Math.min(1, Math.max(0, v))
  const tracks: SidebarMorphTrack[] = []
  function sample(
    el: Element | null,
    at: (p: number) => Keyframe,
    thresholds: number[] = [],
    pseudoElement?: string
  ): void {
    if (el) {
      const offsets = [
        ...new Set([...Array.from({ length: 19 }, (_, i) => (i + 1) / 20), ...thresholds])
      ]
        .filter((p) => p > 0 && p < 1)
        .sort((a, b) => a - b)
      const intermediate = offsets.map((offset) => ({ offset, ...at(offset) }))
      tracks.push({ element: el, pseudoElement, closed: at(0), intermediate, open: at(1) })
    }
  }
  const width = (p: number): number =>
    Math.max(railBox.width, travel * p - gap + (railBox.width + gap) * clamp(1 - 2 * p) ** 2)
  const vertical = (p: number): number => {
    const t = clamp(1 - p / 0.46)
    return t * t * (3 - 2 * t)
  }
  const height = (p: number): number => size + (railBox.height - size) * vertical(p)
  sample(search, (p) => ({
    inlineSize: `${width(p)}px`,
    blockSize: `${height(p)}px`,
    top: `${openTop + (closedTop - openTop) * vertical(p)}px`,
    '--sidebar-rail-mix': vertical(p)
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
        top: `${insetY + (openTop - closedTop) * (1 - vertical(p))}px`,
        '--sidebar-rail-mix': vertical(p)
      }),
      [],
      '::after'
    )
  }
  const diameter = (p: number): number => size + (capSize - size) * vertical(p)
  sample(toggle, (p) => ({
    inlineSize: `${diameter(p)}px`,
    blockSize: `${diameter(p)}px`,
    translate: `${(capRight - closedRight) * vertical(p)}px 0`,
    '--sidebar-rail-mix': vertical(Math.max(0, p - 0.14))
  }))
  // Once the icon changes, roll the real rail face and its paint into its resting position.
  sample(cap, (p) => ({
    translate:
      p === 0
        ? 'none'
        : `${travel * p + (closedRight - capRight) * (1 - vertical(p)) + (capSize - diameter(p)) / 2}px 0`,
    scale: p === 0 ? 'none' : String(diameter(p) / capSize)
  }))
  for (const element of [cap, toggle]) {
    const closed = { visibility: 'visible', opacity: Number(element === cap) }
    const open = { visibility: 'visible', opacity: Number(element === toggle) }
    tracks.push({
      element,
      closed,
      intermediate: [
        { ...closed, offset: 0.14 },
        { ...open, offset: 0.14 }
      ],
      open
    })
  }
  sample(search.querySelector('[data-sidebar-search-inner]'), (p) => ({
    opacity: clamp((width(p) - 65) / 24)
  }))
  sample(
    search.querySelector('[data-sidebar-search-shortcut]'),
    (p) => ({ opacity: clamp((width(p) - 156) / 18) }),
    [(156 + gap) / travel, (174 + gap) / travel]
  )
  for (const button of rail.querySelectorAll<HTMLElement>(
    'button:not([data-app-rail-item="workspaces"])'
  )) {
    const face = button.querySelector<HTMLElement>('[data-rail-face]') ?? button
    const bottom = button.offsetTop + (button.offsetHeight + face.offsetHeight) / 2
    sample(button, (p) => ({ opacity: clamp((height(p) - bottom + 3) / 3) }))
  }
  return tracks
}
