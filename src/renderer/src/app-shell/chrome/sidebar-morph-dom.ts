import { APP_RAIL_WIDTH } from '@/components/app-rail/app-rail-layout'

export type SidebarMorphTrack = {
  element: Element
  closed: Keyframe
  intermediate?: Keyframe[]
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
      tracks.push({
        element: spacer,
        closed: { width: `${reserve}px` },
        intermediate: [
          { offset: Math.min(1, reserve / (expandedWidth - APP_RAIL_WIDTH)), width: '0px' }
        ],
        open: { width: '0px' }
      })
    }
  }
  if (roller) {
    for (const [i, icon] of Array.from(roller.children).entries()) {
      const closed = { visibility: i === 0 ? 'hidden' : 'visible' }
      const open = { visibility: i === 0 ? 'visible' : 'hidden' }
      tracks.push({
        element: icon,
        closed,
        intermediate: [
          { ...closed, offset: 0.5 },
          { ...open, offset: 0.5 }
        ],
        open
      })
    }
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
  const account = column.querySelector<HTMLElement>('[data-app-rail-group="account"]')
  const rest = { transform: 'translateX(0)' }
  for (const element of [account, rail]) {
    if (element) {
      tracks.push({ element, closed: rest, open: { transform: `translateX(-${railEnd}px)` } })
    }
  }
  if (toolbar) {
    tracks.push({ element: toolbar, closed: { transform: `translateX(${railEnd}px)` }, open: rest })
  }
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
