import { getUIZoomFactor } from './ui-zoom'

const RAIL_LEFT_GAP = 8
const RAIL_PILL_WIDTH = 32
const CONTROL_GAP = 6

export function syncLeftColumnControlMetrics(
  column: HTMLElement,
  collapsed: boolean,
  sidebarWidth: number
): void {
  if (column.hasAttribute('data-sidebar-animating')) {
    return
  }
  const colRect = column.getBoundingClientRect()
  const slot = column.querySelector('[data-native-close-slot]')?.getBoundingClientRect()
  const slotX = slot ? slot.left - colRect.left : RAIL_LEFT_GAP
  const landing = column.querySelector('[data-sidebar-collapse]:not([data-moving-sidebar-toggle])')
  const shell = column.querySelector<HTMLElement>('[data-sidebar-content-shell]')
  const isDragResizing = shell?.getAttribute('data-sidebar-resizing') === 'true'
  const trustLiveRect =
    !collapsed &&
    landing !== null &&
    !column.hasAttribute('data-sidebar-animating') &&
    (isDragResizing || Math.abs(colRect.width - sidebarWidth) < 2)
  let openX = sidebarWidth - RAIL_LEFT_GAP / 2 - RAIL_PILL_WIDTH
  let openY = RAIL_LEFT_GAP
  let toggleWidth = RAIL_PILL_WIDTH
  if (trustLiveRect) {
    const anchor = landing.getBoundingClientRect()
    openX = anchor.left - colRect.left
    openY = anchor.top - colRect.top
    toggleWidth = anchor.width || RAIL_PILL_WIDTH
  }
  column.style.setProperty('--sidebar-toggle-open-x', `${openX}px`)
  column.style.setProperty('--sidebar-toggle-top', `${openY}px`)
  const angle = ((openX - slotX) * 360) / (Math.PI * toggleWidth)
  column.style.setProperty('--sidebar-toggle-roll', `${-angle}deg`)

  const search = trustLiveRect
    ? column
        .querySelector('[data-sidebar-search-trigger]:not([data-rolling-sidebar-search])')
        ?.getBoundingClientRect()
    : null
  if (search?.width) {
    column.style.setProperty('--sidebar-search-left', `${search.left - colRect.left}px`)
    column.style.setProperty('--sidebar-search-width', `${search.width}px`)
  } else {
    const padRect = column.querySelector('.titlebar-traffic-light-pad')?.getBoundingClientRect()
    const leftFallback =
      padRect && padRect.width > 48 ? padRect.right - colRect.left : 80 / getUIZoomFactor()
    const widthFallback = Math.max(0, openX - CONTROL_GAP - leftFallback)
    column.style.setProperty('--sidebar-search-left', `${leftFallback}px`)
    column.style.setProperty('--sidebar-search-width', `${widthFallback}px`)
  }
}
