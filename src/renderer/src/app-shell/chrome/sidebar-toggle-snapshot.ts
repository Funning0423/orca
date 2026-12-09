import type { SidebarFlightSide } from './sidebar-animation-flight'

const SNAPSHOT_TTL_MS = 80
const leftPreToggleHooks = new Set<() => void>()
const primedToggleTs: Record<SidebarFlightSide, number> = { left: 0, right: 0 }
let premeasuredChatSnapshot: { widths: [HTMLElement, number][]; ts: number } | null = null

export function measureVisibleChatColumnWidths(): [HTMLElement, number][] {
  const widths: [HTMLElement, number][] = []
  for (const col of document.querySelectorAll<HTMLElement>(
    '[data-native-chat-transcript-column]'
  )) {
    const width = col.getBoundingClientRect().width
    if (width > 0) {
      widths.push([col, width])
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
  primedToggleTs[side] = now
  const hasLockedColumn = document.querySelector('[data-orca-anim-width-locked="true"]') !== null
  if (!hasLockedColumn) {
    premeasuredChatSnapshot = { widths: measureVisibleChatColumnWidths(), ts: now }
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

export function consumePremeasuredChatColumnWidths(): [HTMLElement, number][] | undefined {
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
