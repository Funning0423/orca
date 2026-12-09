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
  const toolbar = shell.querySelector<HTMLElement>('[data-sidebar-footer-toolbar]')
  const container = column.getBoundingClientRect()
  const box = shell.getBoundingClientRect()
  const pill = rail?.getBoundingClientRect()
  const top = box.top - container.top
  const bottom = (toolbar?.getBoundingClientRect().bottom ?? box.bottom) - container.top
  const railTop = pill ? pill.top - container.top : top
  const railBottom = pill ? pill.bottom - container.top : top
  const railEnd = pill ? pill.right - box.left : 0
  const tracks: SidebarMorphTrack[] = [
    {
      element: shell,
      closed: { width: `${APP_RAIL_WIDTH}px` },
      open: { width: `${expandedWidth}px` }
    }
  ]
  const roller = column.querySelector<HTMLElement>('[data-sidebar-toggle-roll]')
  const controls = column.querySelector<HTMLElement>('.titlebar-left > div')
  if (roller && controls) {
    const reserve = Math.max(0, controls.getBoundingClientRect().width - APP_RAIL_WIDTH)
    for (const spacer of column.nextElementSibling?.querySelectorAll<HTMLElement>(
      '[data-tab-sidebar-spacer]'
    ) ?? []) {
      tracks.push({ element: spacer, closed: { width: `${reserve}px` }, open: { width: '0px' } })
    }
  }
  if (roller && pill?.width) {
    const turns = Math.max(1, Math.round((expandedWidth - APP_RAIL_WIDTH) / (Math.PI * pill.width)))
    tracks.push({
      element: roller,
      closed: { transform: `rotateZ(${-360 * turns}deg) rotateY(180deg)` },
      open: { transform: 'rotateZ(0deg) rotateY(0deg)' }
    })
  }
  if (outline) {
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
  const viewport = shell.querySelector<HTMLElement>('[data-sidebar-content-viewport]')
  if (viewport) {
    const hiddenBottom = Math.max(
      0,
      viewport.getBoundingClientRect().bottom - container.top - railBottom
    )
    tracks.push({
      element: viewport,
      closed: { transform: `translateX(${railEnd}px)`, clipPath: `inset(0 0 ${hiddenBottom}px 0)` },
      open: { transform: 'translateX(0)', clipPath: 'inset(0)' }
    })
  }
  if (rail) {
    tracks.push({
      element: rail,
      closed: { clipPath: 'inset(-8px 0 -8px -8px)' },
      open: { clipPath: `inset(-8px ${railEnd}px -8px -8px)` }
    })
  }
  // The two footer faces trade the same horizontal pixels while the shell reveals the other buttons.
  const account = column.querySelector<HTMLElement>('[data-app-rail-group="account"]')
  if (toolbar && account) {
    const width = account.getBoundingClientRect().width
    tracks.push(
      {
        element: toolbar,
        closed: { clipPath: `inset(-4px -4px -4px ${width}px)` },
        open: { clipPath: 'inset(-4px)' }
      },
      {
        element: account,
        closed: { clipPath: 'inset(-4px 0 -4px -4px)' },
        open: { clipPath: `inset(-4px ${width + 4}px -4px -4px)` }
      }
    )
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
