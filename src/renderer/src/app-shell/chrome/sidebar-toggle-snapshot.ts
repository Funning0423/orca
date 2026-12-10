import { measureVisibleChatColumns, type ChatColumnMeasurement } from './sidebar-chat-flight-source'
import type { SidebarFlightSide } from './sidebar-animation-flight'

const SNAPSHOT_TTL_MS = 80
const leftPreToggleHooks = new Set<() => void>()
const primedToggleTs: Record<SidebarFlightSide, number> = { left: 0, right: 0 }
let premeasuredChatSnapshot: { widths: ChatColumnMeasurement[]; ts: number } | null = null

/** Lay out the clipped workspace list once before opening it. Its rows stay at their expanded width. */
export function runWorkspaceRailAction(trigger: HTMLElement, action: () => void): void {
  const stage = trigger
    .closest('[data-macos-sidebar-row]:not([data-sidebar-open])')
    ?.querySelector<HTMLElement>('[data-sidebar-motion-stage="folded"]')
  if (!stage) {
    requestAnimationFrame(action)
    return
  }
  stage.dataset.sidebarPreparing = ''
  const layout = new ResizeObserver(() => {
    layout.disconnect()
    if (stage.isConnected) {
      primeSidebarToggleSnapshot('left')
    }
  })
  layout.observe(stage)
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      layout.disconnect()
      try {
        if (trigger.isConnected) {
          action()
        }
      } finally {
        requestAnimationFrame(() => delete stage.dataset.sidebarPreparing)
      }
    })
  )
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
  premeasuredChatSnapshot = { widths: measureVisibleChatColumns(), ts: now }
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
