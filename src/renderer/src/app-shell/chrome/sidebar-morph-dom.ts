import {
  RAIL_PACKED_OFFSET,
  measureSearchRailMorph,
  railGrowth,
  railMorphOffsets,
  railWidthProgress
} from './sidebar-search-rail-morph'
import { APP_RAIL_WIDTH } from '@/components/app-rail/app-rail-layout'
import { measureSidebarFooterMorph } from './sidebar-footer-morph'

export type SidebarMorphTrack = {
  element: Element
  pseudoElement?: string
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
    const headerOverflow = controls.getBoundingClientRect().width - APP_RAIL_WIDTH
    for (const spacer of column.nextElementSibling?.querySelectorAll<HTMLElement>(
      '[data-tab-sidebar-spacer]'
    ) ?? []) {
      const stripInset =
        spacer.hasAttribute('data-workspace-history-spacer') && spacer.parentElement
          ? Number.parseFloat(getComputedStyle(spacer.parentElement).paddingInlineStart)
          : 0
      const reserve = Math.max(0, headerOverflow - stripInset)
      if (!reserve) {
        continue
      }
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
      const closed = { opacity: i === 0 ? 0 : 1 }
      const open = { opacity: i === 0 ? 1 : 0 }
      tracks.push({
        element: icon,
        closed,
        intermediate: [
          { ...closed, offset: RAIL_PACKED_OFFSET },
          { ...open, offset: RAIL_PACKED_OFFSET }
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
  const searchTracks = rail ? measureSearchRailMorph(column, shell, rail, expandedWidth) : []
  tracks.push(...searchTracks)
  if (pill && rail && modules.length) {
    const bottom = Math.max(...modules.map(({ box }) => box.bottom))
    const railBodyTop = Math.max(shell.getBoundingClientRect().top, pill.top + pill.width)
    const totalModuleHeight = modules.reduce((sum, { box }) => sum + box.height, 0)
    const availableBody = Math.max(0, pill.bottom - railBodyTop)
    const scaleY = totalModuleHeight > 0 ? Math.min(1, availableBody / totalModuleHeight) : 1
    let packedTop = railBodyTop
    for (const { element, box } of modules) {
      const targetHeight = box.height * scaleY
      const movement = packedTop - box.top
      const shape = (p: number): Keyframe => {
        const folded = 1 - p
        const y = movement * folded
        const widthProgress = searchTracks.length ? railWidthProgress(p) : p
        const right = Math.max(0, box.width - pill.width) * (1 - widthProgress)
        const bottomInset = (box.height - targetHeight) * folded
        const railBottom = pill.top + pill.width + (pill.height - pill.width) * railGrowth(p)
        const topInset = searchTracks.length ? Math.max(0, railBottom - box.top - y) : 0
        return {
          translate: `0 ${y}px`,
          clipPath: `inset(${topInset}px ${right}px ${bottomInset}px 0 round 16px)`
        }
      }
      tracks.push({
        element,
        closed: shape(0),
        open: shape(1),
        intermediate: searchTracks.length
          ? railMorphOffsets.map((offset) => ({ offset, ...shape(offset) }))
          : undefined
      })
      packedTop += targetHeight
    }
    if (!searchTracks.length) {
      const railCap = 0.26
      const railMid = 0.14
      const deltaW = Math.max(0, expandedWidth - APP_RAIL_WIDTH)
      const deltaH = Math.max(0, bottom - pill.top - pill.height)
      tracks.push({
        element: rail,
        closed: {
          width: `${pill.width}px`,
          height: `${pill.height}px`,
          opacity: 1
        },
        intermediate: [
          {
            offset: railMid,
            width: `${pill.width + deltaW * railMid}px`,
            height: `${pill.height + deltaH * railMid}px`,
            opacity: 1
          },
          {
            offset: railCap,
            width: `${pill.width + deltaW * railCap}px`,
            height: `${pill.height + deltaH * railCap}px`,
            opacity: 0
          }
        ],
        open: {
          width: `${pill.width + deltaW * railCap}px`,
          height: `${pill.height + deltaH * railCap}px`,
          opacity: 0
        }
      })
    }
  } else if (rail && !searchTracks.length) {
    tracks.push({
      element: rail,
      closed: { opacity: 1 },
      intermediate: [
        { opacity: 1, offset: 0.14 },
        { opacity: 0, offset: 0.25 }
      ],
      open: { opacity: 0 }
    })
  }
  const viewport = shell.querySelector<HTMLElement>('[data-sidebar-content-viewport]')
  const account = column.querySelector<HTMLElement>('[data-app-rail-group="account"]')
  function fade(element: Element | null | undefined, from: number, to: number, compact = false) {
    if (!element) {
      return
    }
    const closed = { opacity: compact ? 1 : 0 }
    const open = { opacity: compact ? 0 : 1 }
    tracks.push({
      element,
      closed,
      open,
      intermediate: [
        { ...closed, offset: from },
        { ...open, offset: to }
      ]
    })
  }
  if (!searchTracks.length) {
    for (const button of rail?.querySelectorAll('button') ?? []) {
      fade(button, 0.02, 0.13, true)
    }
  }
  const footerTracks = toolbar && account ? measureSidebarFooterMorph(toolbar, account) : []
  if (footerTracks.length) {
    tracks.push(...footerTracks)
  } else {
    fade(account, 0.05, 0.18, true)
    fade(toolbar, 0.14, 0.26)
  }
  if (!searchTracks.length) {
    fade(viewport, 0.14, 0.25)
    for (const { element } of modules) {
      for (const child of Array.from(element.children)) {
        if (child instanceof HTMLElement && child.offsetHeight > 0) {
          fade(child, 0.22, 0.36)
        }
      }
    }
  }
  const style = getComputedStyle(column)
  const duration = style.getPropertyValue('--orca-sidebar-duration').trim()
  return {
    shell,
    search: searchTracks.length ? searchTracks[0].element : null,
    tracks,
    expandedWidth,
    easing: style.getPropertyValue('--orca-sidebar-ease').trim(),
    duration: Number.parseFloat(duration) * (duration.endsWith('ms') ? 1 : 1000)
  }
}
