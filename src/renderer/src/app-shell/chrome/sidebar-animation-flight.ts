type SidebarFlightSide = 'left' | 'right'

const activeTokens: Record<SidebarFlightSide, Set<symbol>> = {
  left: new Set<symbol>(),
  right: new Set<symbol>()
}
const lockedColumns = new Set<HTMLElement>()
const settleListeners = new Set<() => void>()

const CHAT_ROW_SELECTOR = '[data-native-chat-row-key]'
const BOTTOM_FOLLOW_TOLERANCE_PX = 8

function findChatScroller(column: HTMLElement): HTMLElement | null {
  let cursor = column.parentElement
  while (cursor && cursor !== document.documentElement) {
    const overflowY = getComputedStyle(cursor).overflowY
    if (
      (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
      cursor.clientHeight > 0
    ) {
      return cursor
    }
    cursor = cursor.parentElement
  }
  return null
}

function findVisibleAnchorRow(
  scroller: HTMLElement,
  column: HTMLElement
): { row: HTMLElement; offset: number } | null {
  const scrollerTop = scroller.getBoundingClientRect().top
  const scrollerBottom = scroller.getBoundingClientRect().bottom
  let fallback: { row: HTMLElement; offset: number } | null = null
  for (const row of column.querySelectorAll<HTMLElement>(CHAT_ROW_SELECTOR)) {
    const rect = row.getBoundingClientRect()
    if (rect.height <= 0 || rect.bottom <= scrollerTop + 4 || rect.top >= scrollerBottom) {
      continue
    }
    const offset = rect.top - scrollerTop
    if (offset >= -4) {
      return { row, offset }
    }
    if (!fallback) {
      fallback = { row, offset }
    }
  }
  return fallback
}

type ColumnAnchorSnapshot = {
  column: HTMLElement
  scroller: HTMLElement | null
  wasAtBottom: boolean
  anchor: { row: HTMLElement; offset: number } | null
}

/** Capture each column's scroll/row anchor before releasing width lock, then compensate synchronously before paint. */
export function unlockColumnsWithScrollAnchor(columns: Iterable<HTMLElement>): void {
  const snapshots: ColumnAnchorSnapshot[] = []
  for (const col of columns) {
    const scroller = col.isConnected ? findChatScroller(col) : null
    if (!scroller) {
      snapshots.push({ column: col, scroller: null, wasAtBottom: false, anchor: null })
      continue
    }
    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
    const distFromBottom = maxScroll - scroller.scrollTop
    const wasAtBottom = maxScroll > 0 && distFromBottom <= BOTTOM_FOLLOW_TOLERANCE_PX
    const anchor = wasAtBottom ? null : findVisibleAnchorRow(scroller, col)
    snapshots.push({ column: col, scroller, wasAtBottom, anchor })
  }

  for (const snap of snapshots) {
    snap.column.style.removeProperty('--orca-anim-locked-width')
    snap.column.removeAttribute('data-orca-anim-width-locked')
  }

  for (const snap of snapshots) {
    const { scroller, wasAtBottom, anchor } = snap
    if (!scroller || !scroller.isConnected) {
      continue
    }
    if (wasAtBottom) {
      const nextMax = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
      scroller.scrollTop = nextMax
    } else if (anchor && anchor.row.isConnected) {
      const nextOffset =
        anchor.row.getBoundingClientRect().top - scroller.getBoundingClientRect().top
      const delta = nextOffset - anchor.offset
      if (Math.abs(delta) >= 0.5) {
        const nextMax = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
        scroller.scrollTop = Math.max(0, Math.min(nextMax, scroller.scrollTop + delta))
      }
    }
  }
}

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

export function isSidebarAnimationInFlight(): boolean {
  return activeTokens.left.size > 0 || activeTokens.right.size > 0
}

export function onSidebarAnimationSettled(listener: () => void): () => void {
  settleListeners.add(listener)
  return () => {
    settleListeners.delete(listener)
  }
}

export function beginSidebarAnimationFlight(side: SidebarFlightSide): () => void {
  const token = Symbol(side)
  const wasIdle = !isSidebarAnimationInFlight()
  activeTokens[side].add(token)
  if (wasIdle) {
    lockVisibleChatColumns()
  }
  if (side === 'right') {
    document.documentElement.setAttribute('data-right-sidebar-animating', 'true')
  }
  let released = false
  return () => {
    if (released) {
      return
    }
    released = true
    if (!activeTokens[side].delete(token)) {
      return
    }
    if (side === 'right' && activeTokens.right.size === 0) {
      document.documentElement.removeAttribute('data-right-sidebar-animating')
    }
    if (!isSidebarAnimationInFlight()) {
      const toUnlock = Array.from(lockedColumns)
      lockedColumns.clear()
      unlockColumnsWithScrollAnchor(toUnlock)
      for (const listener of settleListeners) {
        listener()
      }
    }
  }
}
