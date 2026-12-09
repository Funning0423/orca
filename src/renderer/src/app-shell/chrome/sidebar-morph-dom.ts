import { APP_RAIL_WIDTH } from '@/components/app-rail/app-rail-layout'
import { measureTranscriptGlideTracks } from './sidebar-column-glide'

export type SidebarMorphTrack = {
  element: HTMLElement
  closed: Keyframe
  open: Keyframe
}

export function measureSidebarMorph(column: HTMLElement, expandedWidth: number) {
  const shell = column.querySelector<HTMLElement>('[data-sidebar-content-shell]')
  if (!shell) {
    return null
  }
  const rail = column.querySelector<HTMLElement>('[data-app-rail-group="primary"]')
  const outline = column.querySelector<HTMLElement>('[data-sidebar-glass-outline]')
  const container = column.getBoundingClientRect()
  const box = shell.getBoundingClientRect()
  const pill = rail?.getBoundingClientRect()
  const top = box.top - container.top
  const bottom = box.bottom - container.top
  const railTop = pill ? pill.top - container.top : top
  const railBottom = pill ? pill.bottom - container.top : top
  const tracks: SidebarMorphTrack[] = [
    {
      element: shell,
      closed: {
        width: `${APP_RAIL_WIDTH}px`,
        clipPath: `inset(0px 4px ${Math.max(0, bottom - railTop)}px 8px round 16px 16px 0px 0px)`
      },
      open: {
        width: `${expandedWidth}px`,
        clipPath: 'inset(0px 4px 0px 8px round 16px 16px 0px 0px)'
      }
    }
  ]
  if (outline) {
    // The rectangular wipe exposes the part of the rounded outline not yet occupied by the full sidebar.
    const rim = (y: number, right: number, end: number, split: number) => ({
      clipPath: `inset(${y}px ${right}px calc(100% - ${end}px) 8px round 16px)`,
      clip: `rect(${split}px, ${expandedWidth}px, ${container.height}px, 0px)`
    })
    tracks.push({
      element: outline,
      closed: rim(railTop, expandedWidth - APP_RAIL_WIDTH + 4, railBottom, railTop),
      open: rim(top, 4, bottom, bottom)
    })
  }
  if (rail) {
    tracks.push({
      element: rail,
      closed: { clipPath: 'inset(0px -6px 0px)' },
      open: { clipPath: `inset(${Math.max(0, bottom - railTop)}px -6px 0px)` }
    })
  }
  tracks.push(...measureTranscriptGlideTracks(expandedWidth, box.width))
  const style = getComputedStyle(column)
  const duration = style.getPropertyValue('--orca-shell-duration').trim()
  return {
    shell,
    tracks,
    expandedWidth,
    easing: style.getPropertyValue('--orca-shell-ease').trim(),
    duration: Number.parseFloat(duration) * (duration.endsWith('ms') ? 1 : 1000)
  }
}
