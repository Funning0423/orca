import { getUIZoomFactor } from './ui-zoom'

const RAIL_LEFT_GAP = 8
const RAIL_PILL_WIDTH = 32
const CONTROL_GAP = 6

function setStylePropIfChanged(el: HTMLElement, prop: string, value: string): void {
  if (el.style.getPropertyValue(prop) !== value) {
    el.style.setProperty(prop, value)
  }
}

export function syncLeftColumnControlMetrics(
  column: HTMLElement,
  collapsed: boolean,
  sidebarWidth: number
): void {
  if (column.hasAttribute('data-sidebar-animating')) {
    return
  }
  // Read-all before any style mutation so sibling queries never force a second synchronous layout.
  const colRect = column.getBoundingClientRect()
  const slot = column.querySelector('[data-native-close-slot]')?.getBoundingClientRect()
  const slotX = slot ? slot.left - colRect.left : RAIL_LEFT_GAP
  const landing = column.querySelector('[data-sidebar-collapse]:not([data-moving-sidebar-toggle])')
  const shell = column.querySelector<HTMLElement>('[data-sidebar-content-shell]')
  const isDragResizing = shell?.getAttribute('data-sidebar-resizing') === 'true'
  const trustLiveRect =
    !collapsed && landing !== null && (isDragResizing || Math.abs(colRect.width - sidebarWidth) < 2)
  let openX = sidebarWidth - RAIL_LEFT_GAP / 2 - RAIL_PILL_WIDTH
  let openY = RAIL_LEFT_GAP
  let toggleWidth = RAIL_PILL_WIDTH
  if (trustLiveRect) {
    const anchor = landing.getBoundingClientRect()
    openX = anchor.left - colRect.left
    openY = anchor.top - colRect.top
    toggleWidth = anchor.width || RAIL_PILL_WIDTH
  }
  const search = trustLiveRect
    ? column
        .querySelector('[data-sidebar-search-trigger]:not([data-rolling-sidebar-search])')
        ?.getBoundingClientRect()
    : null
  const padRect = !search?.width
    ? column.querySelector('.titlebar-traffic-light-pad')?.getBoundingClientRect()
    : null

  const angle = ((openX - slotX) * 360) / (Math.PI * toggleWidth)
  const searchLeft = search?.width
    ? search.left - colRect.left
    : padRect && padRect.width > 48
      ? padRect.right - colRect.left
      : 80 / getUIZoomFactor()
  const searchWidth = search?.width ? search.width : Math.max(0, openX - CONTROL_GAP - searchLeft)

  setStylePropIfChanged(column, '--sidebar-toggle-open-x', `${openX}px`)
  setStylePropIfChanged(column, '--sidebar-toggle-top', `${openY}px`)
  setStylePropIfChanged(column, '--sidebar-toggle-roll', `${-angle}deg`)
  setStylePropIfChanged(column, '--sidebar-search-left', `${searchLeft}px`)
  setStylePropIfChanged(column, '--sidebar-search-width', `${searchWidth}px`)
}
