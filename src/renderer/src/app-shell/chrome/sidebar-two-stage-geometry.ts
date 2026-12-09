import { APP_RAIL_WIDTH } from '@/components/app-rail/app-rail-layout'

export const SIDEBAR_PHASE_SPLIT = 0.45
export const RAIL_LEFT_GAP = 8
export const RAIL_TOP = 48
export const RAIL_PILL_WIDTH = 32
export const PILL_INSET = 3
export const ITEM_SIZE = 26
export const CONTROL_GAP = 6
const PILL_RADIUS = RAIL_PILL_WIDTH / 2
const ROW_TRAVEL_PX = 12
const ROW_STAGGER_SPAN = 0.24
const MIN_OUTLINE_SLIVER_PX = 2

function cubicBezierSample(x1: number, y1: number, x2: number, y2: number, x: number): number {
  if (x <= 0) {
    return 0
  }
  if (x >= 1) {
    return 1
  }
  let lo = 0
  let hi = 1
  for (let i = 0; i < 16; i += 1) {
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

/** Zero-slope endpoints at both u=0 (collapse p=0.45 handoff) and u=1 (expand p=1 arrival) for smooth X deceleration. */
export function easeSidebarHorizontal(t: number): number {
  return cubicBezierSample(0.3, 0, 0.3, 1, t)
}

function snapToDevicePixel(value: number, dpr: number): number {
  const scale = Number.isFinite(dpr) && dpr > 0 ? dpr : 1
  return Math.round(value * scale) / scale
}

function fmt(value: number): string {
  return Number(value.toFixed(3)).toString()
}

/** Build exact upper/lower clip-path polygons slicing one continuous R-rounded vertical pill at ySplit. */
function buildSlicedPillClipPaths(params: {
  x0: number
  x1: number
  r: number
  shellH: number
  outlineRectW: number
  outlineRectH: number
  outlineTopY: number
  curH: number
  ySplit: number
}): { stageClipPath: string; outlineClipPath: string } {
  const { x0, x1, r, shellH, outlineRectW, outlineRectH, outlineTopY, curH, ySplit } = params
  const cx = (x0 + x1) / 2
  const stageBottomInset = Math.max(0, shellH - ySplit)
  const outlineTopInset = outlineTopY + ySplit
  const outlineBottomInset = Math.max(0, outlineRectH - outlineTopY - curH)
  const outlineRightInset = Math.max(0, outlineRectW - x1)

  if (ySplit >= r && ySplit <= curH - r) {
    return {
      stageClipPath: `inset(0px 4px ${fmt(stageBottomInset)}px ${x0}px round ${fmt(r)}px ${fmt(r)}px 0px 0px)`,
      outlineClipPath: `inset(${fmt(outlineTopInset)}px ${fmt(outlineRightInset)}px ${fmt(outlineBottomInset)}px ${x0}px round 0px 0px ${fmt(r)}px ${fmt(r)}px)`
    }
  }

  if (ySplit > curH - r) {
    const dy = Math.min(r, Math.max(0, ySplit - (curH - r)))
    const dx = Math.sqrt(Math.max(0, r * r - dy * dy))
    const xL = cx - dx
    const xR = cx + dx
    const yS = outlineTopY + ySplit
    return {
      stageClipPath: `path('M ${fmt(x0)} ${fmt(r)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x1)} ${fmt(r)} L ${fmt(x1)} ${fmt(curH - r)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(xR)} ${fmt(ySplit)} L ${fmt(xL)} ${fmt(ySplit)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x0)} ${fmt(curH - r)} Z')`,
      outlineClipPath: `path('M ${fmt(xL)} ${fmt(yS)} L ${fmt(xR)} ${fmt(yS)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(xL)} ${fmt(yS)} Z')`
    }
  }

  const dy = Math.min(r, Math.max(0, r - ySplit))
  const dx = Math.sqrt(Math.max(0, r * r - dy * dy))
  const xL = cx - dx
  const xR = cx + dx
  const yT = outlineTopY
  const yS = outlineTopY + ySplit
  const yB = outlineTopY + curH
  return {
    stageClipPath: `path('M ${fmt(xL)} ${fmt(ySplit)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(xR)} ${fmt(ySplit)} Z')`,
    outlineClipPath: `path('M ${fmt(xR)} ${fmt(yS)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x1)} ${fmt(yT + r)} L ${fmt(x1)} ${fmt(yB - r)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x0)} ${fmt(yB - r)} L ${fmt(x0)} ${fmt(yT + r)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(xL)} ${fmt(yS)} Z')`
  }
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
  dpr?: number
  colTop?: number
  shellTop?: number
  outlineTop?: number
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
  stageClipPath: string
  outlineVisible: boolean
  outlineTopInset: number
  outlineBottomInset: number
  outlineRightInset: number
  outlineTopRadius: number
  outlineClipPath: string
  railVisible: boolean
  railClipTop: number
  railClipBottom: number
  botsHeaderLeftClip: number
  toggleX: number
  toggleY: number
  toggleSize: number
  toggleRollDeg: number
  searchRightClip: number
}

/** Measure actual module height below y=48 without inflating short/folded modules up to railHeight. */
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
  return Math.min(maxAllowed, Math.max(0, maxBottom - RAIL_TOP))
}

/** Pure deterministic vertical Y offset for row `index` at canonical progress `p` (zero WAAPI clock). */
export function computeSidebarRowTranslateY(index: number, total: number, p: number): number {
  const clamped = Math.max(0, Math.min(1, p))
  const start = total <= 1 ? 0 : (index / (total - 1)) * ROW_STAGGER_SPAN
  const frac = Math.max(0, Math.min(1, (clamped - start) / (1 - ROW_STAGGER_SPAN)))
  const offset = (1 - easeSidebarShell(frac)) * ROW_TRAVEL_PX
  return offset === 0 ? 0 : -offset
}

/** Pure continuous 2-stage frame geometry across [0, 1] with single outer envelope & pixel-snapped flat seam. */
export function computeSidebarTwoStageFrame(
  p: number,
  metrics: SidebarMotionMetrics
): TwoStageFrame {
  const clamped = Math.max(0, Math.min(1, p))
  const dpr = metrics.dpr && metrics.dpr > 0 ? metrics.dpr : 1
  const colTop = metrics.colTop ?? 0
  const shellTop = metrics.shellTop ?? RAIL_TOP
  const outlineTop = metrics.outlineTop ?? 0
  const outlineTopY = shellTop - outlineTop
  const inVertical = clamped <= SIDEBAR_PHASE_SPLIT
  const v = inVertical ? easeSidebarShell(clamped / SIDEBAR_PHASE_SPLIT) : 1
  const h = inVertical
    ? 0
    : easeSidebarHorizontal((clamped - SIDEBAR_PHASE_SPLIT) / (1 - SIDEBAR_PHASE_SPLIT))

  const shellWidth = APP_RAIL_WIDTH + (metrics.expandedW - APP_RAIL_WIDTH) * h
  // Smoothly interpolate outer bottom from railH (at v=0) to actual module height contentH (at v=1).
  // Remaining lower outline height is railH * (1 - v) >= 0 for ALL module heights (short, folded, or tall).
  const rawCurH = metrics.railH * (1 - v) + metrics.contentH * v
  const rawYSplit = metrics.contentH * v
  const snappedBottomScreen = snapToDevicePixel(colTop + shellTop + rawCurH, dpr)
  const snappedSplitScreen = snapToDevicePixel(colTop + shellTop + rawYSplit, dpr)
  const curH = Math.max(0, snappedBottomScreen - colTop - shellTop)
  const snappedYSplit = Math.max(0, Math.min(curH, snappedSplitScreen - colTop - shellTop))
  const rawRemaining = curH - snappedYSplit
  const outlineVisible =
    inVertical &&
    rawRemaining >= MIN_OUTLINE_SLIVER_PX &&
    (clamped === 0 || snappedYSplit < metrics.contentH)
  const ySplit = outlineVisible ? snappedYSplit : curH
  const stageVisible = clamped > 0 && ySplit > 0

  const remainingContentBelow = Math.max(0, metrics.shellH - metrics.contentH)
  const stageBottomInset = inVertical
    ? Math.max(0, metrics.shellH - ySplit)
    : remainingContentBelow * (1 - h)
  const stageBottomRadius = outlineVisible ? 0 : PILL_RADIUS

  const outlineTopInset = outlineTopY + ySplit
  const outlineBottomInset = Math.max(0, metrics.outlineRectH - outlineTopY - curH)
  const outlineRightInset = Math.max(0, metrics.outlineRectW - RAIL_LEFT_GAP - RAIL_PILL_WIDTH)
  const outlineTopRadius = ySplit === 0 ? PILL_RADIUS : 0

  let stageClipPath = ''
  let outlineClipPath = ''
  if (clamped > 0 && clamped < 1) {
    if (outlineVisible && stageVisible) {
      const r = Math.min(PILL_RADIUS, curH / 2)
      const sliced = buildSlicedPillClipPaths({
        x0: RAIL_LEFT_GAP,
        x1: RAIL_LEFT_GAP + RAIL_PILL_WIDTH,
        r,
        shellH: metrics.shellH,
        outlineRectW: metrics.outlineRectW,
        outlineRectH: metrics.outlineRectH,
        outlineTopY,
        curH,
        ySplit
      })
      stageClipPath = sliced.stageClipPath
      outlineClipPath = sliced.outlineClipPath
    } else {
      stageClipPath = `inset(0px 4px ${fmt(stageBottomInset)}px ${RAIL_LEFT_GAP}px round ${PILL_RADIUS}px)`
      if (outlineVisible) {
        outlineClipPath = `inset(${fmt(outlineTopInset)}px ${fmt(outlineRightInset)}px ${fmt(outlineBottomInset)}px ${RAIL_LEFT_GAP}px round ${PILL_RADIUS}px)`
      }
    }
  } else if (clamped === 0 && outlineVisible) {
    outlineClipPath = `inset(${fmt(outlineTopInset)}px ${fmt(outlineRightInset)}px ${fmt(outlineBottomInset)}px ${RAIL_LEFT_GAP}px round ${PILL_RADIUS}px)`
  }

  const railVisible = outlineVisible && ySplit < metrics.railH - 0.5
  const railClipTop = Math.min(metrics.railH, ySplit)
  const railClipBottom = Math.max(0, metrics.railH - curH)
  const botsHeaderLeftClip = h < 0.35 ? Math.ceil((RAIL_PILL_WIDTH + 4) * (1 - h / 0.35)) : 0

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
    stageVisible,
    stageBottomInset,
    stageBottomRadius,
    stageClipPath,
    outlineVisible,
    outlineTopInset,
    outlineBottomInset,
    outlineRightInset,
    outlineTopRadius,
    outlineClipPath,
    railVisible,
    railClipTop,
    railClipBottom,
    botsHeaderLeftClip,
    toggleX,
    toggleY,
    toggleSize,
    toggleRollDeg,
    searchRightClip
  }
}
