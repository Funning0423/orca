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
  const toolbar = shell.querySelector<HTMLElement>('[data-sidebar-footer-toolbar]')
  const pill = rail?.getBoundingClientRect()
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
    tracks.push({ element: roller, closed: { rotate: '-360deg' }, open: { rotate: '0deg' } })
    for (const [i, icon] of Array.from(roller.children).entries()) {
      const closed = { opacity: i === 0 ? 0 : 1 }
      const open = { opacity: i === 0 ? 1 : 0 }
      tracks.push({
        element: icon,
        closed,
        intermediate: [
          { ...closed, offset: 0.12 },
          { ...open, offset: 0.14 }
        ],
        open
      })
    }
  }

  // Clip fixed-width content at the moving divider so text never reflows during a flight.
  const modules = Array.from(
    shell.querySelectorAll<HTMLElement>('[data-sidebar-bots-split], [data-sidebar-projects-module]')
  )
    .map((element) => ({ element, box: element.getBoundingClientRect() }))
    .filter(({ box }) => box.height > 0)
  if (pill && modules.length) {
    const top = Math.min(...modules.map(({ box }) => box.top))
    const bottom = Math.max(...modules.map(({ box }) => box.bottom))
    const railBodyTop = Math.max(shell.getBoundingClientRect().top, pill.top + pill.width)
    const ratio = Math.min(1, Math.max(0, pill.bottom - railBodyTop) / (bottom - top))
    for (const { element, box } of modules) {
      tracks.push({
        element,
        closed: {
          translate: `0 ${railBodyTop + (box.top - top) * ratio - box.top}px`,
          clipPath: `inset(0 ${Math.max(0, box.width - pill.width)}px ${box.height * (1 - ratio)}px 0 round 16px)`
        },
        open: { translate: '0 0', clipPath: 'inset(0 0px 0px 0 round 16px)' }
      })
    }
  }
  const viewport = shell.querySelector<HTMLElement>('[data-sidebar-content-viewport]')
  const account = column.querySelector<HTMLElement>('[data-app-rail-group="account"]')
  for (const element of [rail, account, viewport, toolbar]) {
    if (!element) {
      continue
    }
    const compact = element === rail || element === account
    const closed = { opacity: compact ? 1 : 0 }
    const open = { opacity: compact ? 0 : 1 }
    tracks.push({
      element,
      closed,
      intermediate: [
        { ...closed, offset: 0.035 },
        { ...open, offset: 0.12 }
      ],
      open
    })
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
