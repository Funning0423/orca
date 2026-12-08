import type { RefObject } from 'react'

/**
 * Sidebar content motion is owned by the single GPU-composited [data-sidebar-motion-stage]
 * two-stage geometric slide/clip choreography instead of per-row WAAPI animations that thrash
 * layout on high-density worktree lists.
 */
export function useSidebarContentReveal(
  _columnRef: RefObject<HTMLDivElement | null>,
  _open: boolean
): void {}
