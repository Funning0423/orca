import { APP_RAIL_WIDTH } from '@/components/app-rail/app-rail-layout'

export const SIDEBAR_PHASE_SPLIT = 0.45
export const RAIL_LEFT_GAP = 8
export const RAIL_TOP = 48
export const RAIL_PILL_WIDTH = 32
export const PILL_INSET = 3
export const ITEM_SIZE = 26
export const CONTROL_GAP = 6
const ROW_TRAVEL_PX = 12
const ROW_STAGGER_SPAN = 0.24

function cubicBezierSample(x1: number, y1: number, x2: number, y2: number, x: number): number {
  if (x <= 0) {
    return 0
  }
  if (x >= 1) {
    return 1
  }
  let lo = 0
  let hi = 1
  for (let i = 0; i < 12; i += 1) {
    const mid = (lo + hi) / 2
    const rest = 1 - mid
    const bx = 3 * rest * rest * mid * x1 + 3 * rest * mid * mid * x2 + mid * mid * mid
    if (bx < x) {
      lo = mid
    } else {
      hi = mid
    }
  }
  const t = (lo + hi) / 2
  const rest = 1 - t
  return 3 * rest * rest * t * y1 + 3 * rest * t * t * y2 + t * t * t
}

export function easeSidebarShell(t: number): number {
  return cubicBezierSample(0.32, 0.72, 0, 1, t)
}

export type SidebarMotionMetrics = {
  expandedW: number
  outlineRectW: number
  outlineRectH: number
  shellH: number
  railH: number
  contentH: number
  openX: number
  openY: number
  railItemX: number
  railItemY: number
  rollDeg: number
  searchLeft: number
  searchWidth: number
}

export type TwoStageFrame = {
  p: number
  v: number
  h: number
  shellWidth: number
  curH: number
  ySplit: number
  stageVisible: boolean
  stageBottomInset: number
  stageBottomRadius: number
  outlineVisible: boolean
  outlineTopInset: number
  outlineBottomInset: number
  outlineRightInset: number
  outlineTopRadius: number
  railVisible: boolean
  railClipTop: number
  toggleX: number
  toggleY: number
  toggleSize: number
  toggleRollDeg: number
  searchRightClip: number
}

/** Cap vertical outline/reveal height strictly to measured modules (never falls back to full column height). */
export function computeSidebarContentHeight(
  measuredBottomsFromColumnTop: number[],
  columnHeight: number,
  railHeight: number
): number {
  const maxAllowed = Math.max(railHeight, columnHeight - RAIL_LEFT_GAP - RAIL_TOP)
  if (measuredBottomsFromColumnTop.length === 0) {
    return Math.min(maxAllowed, railHeight)
  }
  const maxBottom = Math.max(...measuredBottomsFromColumnTop)
  return Math.min(maxAllowed, Math.max(railHeight, maxBottom - RAIL_TOP))
}

/** Pure deterministic vertical Y offset for row `index` at canonical progress `p` (zero WAAPI clock). */
export function computeSidebarRowTranslateY(index: number, total: number, p: number): number {
  const clamped = Math.max(0, Math.min(1, p))
  const start = total <= 1 ? 0 : (index / (total - 1)) * ROW_STAGGER_SPAN
  const frac = Math.max(0, Math.min(1, (clamped - start) / (1 - ROW_STAGGER_SPAN)))
  const offset = (1 - easeSidebarShell(frac)) * ROW_TRAVEL_PX
  return offset === 0 ? 0 : -offset
}

/** Pure continuous 2-stage frame geometry across [0, 1] with C0 continuity across p = 0.45. */
export function computeSidebarTwoStageFrame(
  p: number,
  metrics: SidebarMotionMetrics
): TwoStageFrame {
  const clamped = Math.max(0, Math.min(1, p))
  const inVertical = clamped <= SIDEBAR_PHASE_SPLIT
  const v = inVertical ? easeSidebarShell(clamped / SIDEBAR_PHASE_SPLIT) : 1
  const h = inVertical
    ? 0
    : easeSidebarShell((clamped - SIDEBAR_PHASE_SPLIT) / (1 - SIDEBAR_PHASE_SPLIT))

  const shellWidth = APP_RAIL_WIDTH + (metrics.expandedW - APP_RAIL_WIDTH) * h
  const curH = metrics.railH + (metrics.contentH - metrics.railH) * v
  const ySplit = curH * v
  const remainingContentBelow = Math.max(0, metrics.shellH - metrics.contentH)
  const stageBottomInset = inVertical
    ? Math.max(0, metrics.shellH - ySplit)
    : remainingContentBelow * (1 - h)
  const stageBottomRadius = inVertical ? Math.min(16, Math.max(0, 16 - (curH - ySplit))) : 16

  const outlineTopInset = RAIL_TOP + ySplit
  const outlineBottomInset = Math.max(0, metrics.outlineRectH - RAIL_TOP - curH)
  const outlineRightInset = Math.max(0, metrics.outlineRectW - RAIL_LEFT_GAP - RAIL_PILL_WIDTH)
  const outlineTopRadius = Math.min(16, Math.max(0, 16 - ySplit))
  const outlineVisible = inVertical && curH - ySplit > 0.5
  const railVisible = inVertical && ySplit < metrics.railH - 0.5
  const railClipTop = Math.min(metrics.railH, ySplit)

  const toggleX = metrics.railItemX + (metrics.openX - metrics.railItemX) * h
  const toggleY = metrics.railItemY + (metrics.openY - metrics.railItemY) * h
  const toggleSize = ITEM_SIZE + (RAIL_PILL_WIDTH - ITEM_SIZE) * h
  const toggleRollDeg = metrics.rollDeg * (1 - h)
  const searchVisibleRight = Math.max(0, toggleX - CONTROL_GAP - metrics.searchLeft)
  const searchRightClip = Math.max(0, metrics.searchWidth - searchVisibleRight)

  return {
    p: clamped,
    v,
    h,
    shellWidth,
    curH,
    ySplit,
    stageVisible: clamped > 0,
    stageBottomInset,
    stageBottomRadius,
    outlineVisible,
    outlineTopInset,
    outlineBottomInset,
    outlineRightInset,
    outlineTopRadius,
    railVisible,
    railClipTop,
    toggleX,
    toggleY,
    toggleSize,
    toggleRollDeg,
    searchRightClip
  }
}
