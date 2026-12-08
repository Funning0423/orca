type SidebarFlightSide = 'left' | 'right'

const activeSides = new Set<SidebarFlightSide>()
const lockedColumns = new Set<HTMLElement>()
const settleListeners = new Set<() => void>()

function lockVisibleChatColumns(): void {
  if (lockedColumns.size > 0) {
    return
  }
  const columns = document.querySelectorAll<HTMLElement>('[data-native-chat-transcript-column]')
  const widths: [HTMLElement, number][] = []
  for (const col of columns) {
    const width = col.getBoundingClientRect().width
    if (width > 0) {
      widths.push([col, width])
    }
  }
  for (const [col, width] of widths) {
    col.style.setProperty('--orca-anim-locked-width', `${width.toFixed(1)}px`)
    col.setAttribute('data-orca-anim-width-locked', 'true')
    lockedColumns.add(col)
  }
}

function unlockChatColumns(): void {
  for (const col of lockedColumns) {
    col.style.removeProperty('--orca-anim-locked-width')
    col.removeAttribute('data-orca-anim-width-locked')
  }
  lockedColumns.clear()
}

export function isSidebarAnimationInFlight(): boolean {
  return activeSides.size > 0
}

export function onSidebarAnimationSettled(listener: () => void): () => void {
  settleListeners.add(listener)
  return () => {
    settleListeners.delete(listener)
  }
}

export function beginSidebarAnimationFlight(side: SidebarFlightSide): void {
  const wasEmpty = activeSides.size === 0
  activeSides.add(side)
  if (wasEmpty) {
    lockVisibleChatColumns()
    document.documentElement.setAttribute('data-sidebar-animating-any', 'true')
  }
  if (side === 'left') {
    document.documentElement.setAttribute('data-left-sidebar-animating', 'true')
  } else {
    document.documentElement.setAttribute('data-right-sidebar-animating', 'true')
  }
}

export function endSidebarAnimationFlight(side: SidebarFlightSide): void {
  if (!activeSides.delete(side)) {
    return
  }
  if (side === 'left') {
    document.documentElement.removeAttribute('data-left-sidebar-animating')
  } else {
    document.documentElement.removeAttribute('data-right-sidebar-animating')
  }
  if (activeSides.size === 0) {
    document.documentElement.removeAttribute('data-sidebar-animating-any')
    unlockChatColumns()
    for (const listener of settleListeners) {
      listener()
    }
  }
}
