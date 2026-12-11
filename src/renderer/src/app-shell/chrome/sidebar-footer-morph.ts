import type { SidebarMorphTrack } from './sidebar-morph-dom'
import {
  RAIL_PACKED_OFFSET,
  railMorphOffsets,
  railWidthProgress
} from './sidebar-search-rail-morph'

/** The rail keeps painting its real account face until the toolbar rolls out of it. */
export function measureSidebarFooterMorph(
  toolbar: HTMLElement,
  account: HTMLElement
): SidebarMorphTrack[] {
  const target = account.querySelector('[data-rail-face]')?.getBoundingClientRect()
  const buttons = Array.from(toolbar.querySelectorAll('button:has([data-dock-button-face])'))
    .map((element) => ({ element, box: element.getBoundingClientRect() }))
    .filter(({ box }) => box.width > 0)
  if (!target?.width || buttons.length === 0) {
    return []
  }
  const tracks: SidebarMorphTrack[] = []
  function track(element: Element, frame: (p: number) => Keyframe): void {
    const at = (offset: number) => ({ offset, ...frame(railWidthProgress(offset)) })
    tracks.push({
      element,
      closed: at(0),
      intermediate: railMorphOffsets.map(at),
      open: at(1)
    })
  }
  function selectFace(element: Element, compact: boolean): void {
    const closed = { opacity: compact ? 1 : 0 }
    const open = { opacity: compact ? 0 : 1 }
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
  const first = buttons[0].box
  const gearRight = target.right
  for (const [i, { element, box }] of buttons.entries()) {
    const previous = buttons[i - 1]?.box
    if (!previous) {
      selectFace(element, false)
    }
    track(element, (p) => {
      const right = gearRight + (box.right - gearRight) * p
      const width = target.width + (box.width - target.width) * p
      const spacing = previous ? (box.right - previous.right) * p : width
      return {
        ...(previous && {
          '--footer-face-opacity': Math.min(1, spacing / 18),
          '--footer-icon-opacity': Math.max(0, Math.min(1, (spacing - 28) / 6))
        }),
        transformOrigin: 'right bottom',
        translate: `${right - box.right}px ${(target.bottom - box.bottom) * (1 - p)}px`,
        scale: `${width / box.width} ${(target.height + (box.height - target.height) * p) / box.height}`,
        zIndex: buttons.length - i
      }
    })
  }
  selectFace(account, true)
  track(account, (p) => ({
    translate: `${(first.right - gearRight) * p}px ${(first.bottom - target.bottom) * p}px`,
    transformOrigin: 'right bottom',
    scale: `${1 + (first.width / target.width - 1) * p} ${1 + (first.height / target.height - 1) * p}`
  }))
  return tracks
}
