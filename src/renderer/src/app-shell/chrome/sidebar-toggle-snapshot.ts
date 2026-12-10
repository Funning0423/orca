import { measureChatColumn, type ChatColumnMeasurement } from './sidebar-chat-flight-source'
import { isSidebarAnimationInFlight, type SidebarFlightSide } from './sidebar-animation-flight'

const SNAPSHOT_TTL_MS = 80
const leftPreToggleHooks = new Set<() => void>()
const primedToggleTs: Record<SidebarFlightSide, number> = { left: 0, right: 0 }
let premeasuredChatSnapshot: { widths: ChatColumnMeasurement[]; ts: number } | null = null

function leftSidebarExpansion(): number | undefined {
  const shell = document.querySelector<HTMLElement>('[data-sidebar-expanded-width]')
  if (!shell) {
    return undefined
  }
  return Math.max(
    0,
    Number(shell.dataset.sidebarExpandedWidth) - shell.getBoundingClientRect().width
  )
}

function rightSidebarExpansion(): number | undefined {
  const container = document.querySelector('[data-right-sidebar-container]')
  const panel = container?.querySelector('[data-right-sidebar-shell]')
  if (!container || !panel) {
    return undefined
  }
  return Math.max(0, panel.getBoundingClientRect().width - container.getBoundingClientRect().width)
}

function staysAtMaximumWidth(column: HTMLElement, width: number, expansion: number): boolean {
  const parent = column.parentElement
  if (
    !parent?.classList.contains('native-chat-transcript-inset') ||
    column.closest('[data-split-group]')
  ) {
    return false
  }
  const maxWidth = getComputedStyle(column).maxWidth
  if (!maxWidth.endsWith('px') || Math.abs(width - Number.parseFloat(maxWidth)) > 0.1) {
    return false
  }
  const style = getComputedStyle(parent)
  return (
    parent.clientWidth -
      Number.parseFloat(style.paddingLeft) -
      Number.parseFloat(style.paddingRight) -
      expansion >=
    width + 1
  )
}

function measureChatWidthsToLock(side: SidebarFlightSide): ChatColumnMeasurement[] {
  const widths: ChatColumnMeasurement[] = []
  const singleFlight = !isSidebarAnimationInFlight()
  const panel = singleFlight
    ? document.querySelector<HTMLElement>(
        side === 'left' ? '[data-sidebar-content-shell]' : '[data-right-sidebar-container]'
      )
    : null
  const expansion = singleFlight
    ? side === 'right'
      ? rightSidebarExpansion()
      : leftSidebarExpansion()
    : undefined
  for (const col of document.querySelectorAll<HTMLElement>(
    '[data-native-chat-transcript-column]'
  )) {
    const width = col.getBoundingClientRect().width
    if (width > 0 && !(expansion !== undefined && staysAtMaximumWidth(col, width, expansion))) {
      widths.push(measureChatColumn(col, width, panel))
    }
  }
  return widths
}

/** Read layout geometry on the clean DOM BEFORE store state flips so useLayoutEffect never forces a sync reflow. */
export function primeSidebarToggleSnapshot(side: SidebarFlightSide): void {
  if (typeof document === 'undefined' || typeof performance === 'undefined') {
    return
  }
  const now = performance.now()
  if (
    primedToggleTs[side] > 0 &&
    now - primedToggleTs[side] <= 64 &&
    premeasuredChatSnapshot !== null &&
    now - premeasuredChatSnapshot.ts <= 64
  ) {
    return
  }
  primedToggleTs[side] = now
  const hasLockedColumn = document.querySelector('[data-orca-anim-width-locked="true"]') !== null
  if (!hasLockedColumn) {
    premeasuredChatSnapshot = { widths: measureChatWidthsToLock(side), ts: now }
  }
  if (side === 'left') {
    for (const hook of leftPreToggleHooks) {
      hook()
    }
  }
}

export function registerLeftSidebarPreToggleHook(hook: () => void): () => void {
  leftPreToggleHooks.add(hook)
  return () => {
    leftPreToggleHooks.delete(hook)
  }
}

export function hasRecentSidebarToggleSnapshot(side: SidebarFlightSide): boolean {
  return (
    typeof performance !== 'undefined' &&
    primedToggleTs[side] > 0 &&
    performance.now() - primedToggleTs[side] <= SNAPSHOT_TTL_MS
  )
}

export function consumePremeasuredChatColumnWidths(): ChatColumnMeasurement[] | undefined {
  const snap = premeasuredChatSnapshot
  premeasuredChatSnapshot = null
  if (
    !snap ||
    typeof performance === 'undefined' ||
    performance.now() - snap.ts > SNAPSHOT_TTL_MS
  ) {
    return undefined
  }
  return snap.widths
}
