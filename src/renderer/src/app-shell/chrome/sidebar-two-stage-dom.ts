import {
  CONTROL_GAP,
  PILL_INSET,
  RAIL_LEFT_GAP,
  RAIL_PILL_WIDTH,
  RAIL_TOP,
  computeSidebarContentHeight,
  computeSidebarRowTranslateY,
  type SidebarMotionMetrics,
  type TwoStageFrame
} from './sidebar-two-stage-geometry'
import { collectSidebarRevealRows } from './use-sidebar-content-reveal'

export type SidebarTwoStageDomNodes = {
  column: HTMLElement
  shell: HTMLElement
  stage: HTMLElement | null
  outline: HTMLElement | null
  railSlot: HTMLElement | null
  railGroup: HTMLElement | null
  botsHeader: HTMLElement | null
  movingToggle: HTMLElement | null
  toggleRoll: HTMLElement | null
  rollingSearch: HTMLElement | null
  rows: HTMLElement[]
}

export function collectSidebarTwoStageNodes(column: HTMLElement): SidebarTwoStageDomNodes | null {
  const shell = column.querySelector<HTMLElement>('[data-sidebar-content-shell]')
  if (!shell) {
    return null
  }
  const movingToggle = column.querySelector<HTMLElement>('[data-moving-sidebar-toggle]')
  const railSlot = column.querySelector<HTMLElement>("[data-app-rail-slot='overlay']")
  return {
    column,
    shell,
    stage: column.querySelector<HTMLElement>('[data-sidebar-motion-stage]'),
    outline: column.querySelector<HTMLElement>('[data-sidebar-glass-outline]'),
    railSlot,
    railGroup: railSlot?.querySelector<HTMLElement>("[data-app-rail-group='primary']") ?? null,
    botsHeader: column.querySelector<HTMLElement>(
      '[data-sidebar-motion-stage] [data-sidebar-section-header]'
    ),
    movingToggle,
    toggleRoll: movingToggle?.querySelector<HTMLElement>('[data-sidebar-toggle-roll]') ?? null,
    rollingSearch: column.querySelector<HTMLElement>('[data-rolling-sidebar-search]'),
    rows: collectSidebarRevealRows(column)
  }
}

export function readSidebarTwoStageMetrics(
  nodes: SidebarTwoStageDomNodes,
  expandedW: number
): { metrics: SidebarMotionMetrics; shellWidth: number } {
  const style = getComputedStyle(nodes.column)
  const colRect = nodes.column.getBoundingClientRect()
  const outlineRect = nodes.outline?.getBoundingClientRect()
  const outlineRectW = outlineRect?.width || expandedW
  const outlineRectH = outlineRect?.height || colRect.height
  const shellRect = nodes.shell.getBoundingClientRect()
  const shellH = shellRect.height || Math.max(0, colRect.height - RAIL_TOP)
  const shellTop = shellRect.height > 0 ? shellRect.top - colRect.top : RAIL_TOP
  const outlineTop = outlineRect && outlineRect.height > 0 ? outlineRect.top - colRect.top : 0
  const railH = Number.parseFloat(style.getPropertyValue('--sidebar-rail-height')) || 192
  const moduleBottoms: number[] = []
  for (const sel of ['[data-sidebar-bots-split]', '[data-sidebar-projects-module]']) {
    const el = nodes.column.querySelector<HTMLElement>(sel)
    const rect = el?.getBoundingClientRect()
    if (rect && rect.height > 0) {
      moduleBottoms.push(rect.bottom - colRect.top)
    }
  }
  const contentH = computeSidebarContentHeight(moduleBottoms, colRect.height, railH)
  const openX =
    Number.parseFloat(style.getPropertyValue('--sidebar-toggle-open-x')) ||
    expandedW - RAIL_LEFT_GAP / 2 - RAIL_PILL_WIDTH
  const openY = Number.parseFloat(style.getPropertyValue('--sidebar-toggle-top')) || RAIL_LEFT_GAP
  const railItemY =
    Number.parseFloat(style.getPropertyValue('--sidebar-rail-first-top')) || RAIL_TOP + PILL_INSET
  const rollDeg = Number.parseFloat(style.getPropertyValue('--sidebar-toggle-roll')) || 0
  const searchLeft = Number.parseFloat(style.getPropertyValue('--sidebar-search-left')) || 80
  const searchWidth =
    Number.parseFloat(style.getPropertyValue('--sidebar-search-width')) ||
    Math.max(0, openX - CONTROL_GAP - searchLeft)
  return {
    shellWidth: shellRect.width,
    metrics: {
      expandedW,
      outlineRectW,
      outlineRectH,
      shellH,
      railH,
      contentH,
      openX,
      openY,
      railItemX: RAIL_LEFT_GAP + PILL_INSET,
      railItemY,
      rollDeg,
      searchLeft,
      searchWidth,
      dpr:
        typeof window !== 'undefined' && window.devicePixelRatio > 0 ? window.devicePixelRatio : 1,
      colTop: colRect.top,
      shellTop,
      outlineTop
    }
  }
}

function clearProps(el: HTMLElement | null, props: readonly string[]): void {
  if (!el) {
    return
  }
  for (const prop of props) {
    el.style.removeProperty(prop)
  }
}

export function clearSidebarTwoStageInlineStyles(nodes: SidebarTwoStageDomNodes): void {
  clearProps(nodes.shell, ['clip-path', 'transition'])
  clearProps(nodes.stage, ['transform', 'visibility', 'opacity'])
  clearProps(nodes.outline, ['clip-path', 'visibility'])
  clearProps(nodes.railSlot, ['visibility'])
  clearProps(nodes.railGroup, ['clip-path'])
  clearProps(nodes.botsHeader, ['clip-path'])
  clearProps(nodes.movingToggle, ['transform', 'inline-size', 'block-size', 'transition'])
  clearProps(nodes.toggleRoll, ['transform', 'transition'])
  clearProps(nodes.rollingSearch, ['clip-path', 'transition'])
  for (const row of nodes.rows) {
    row.style.removeProperty('translate')
  }
}

export function applySidebarTwoStageFrame(
  nodes: SidebarTwoStageDomNodes,
  frame: TwoStageFrame
): void {
  nodes.column.toggleAttribute('data-sidebar-vertical-outline', frame.outlineVisible)
  nodes.shell.style.transition = 'none'
  nodes.shell.style.width = `${frame.shellWidth.toFixed(2)}px`
  nodes.shell.style.clipPath = frame.stageClipPath

  if (nodes.stage) {
    // Keep visibility steady across frames 0->1 and hide p=0 via non-inherited opacity to avoid a second full-subtree style recalc.
    nodes.stage.style.visibility = 'visible'
    nodes.stage.style.opacity = frame.stageVisible ? '1' : '0'
    nodes.stage.style.transform = 'translate3d(0, 0, 0)'
  }

  if (nodes.outline) {
    if (frame.outlineVisible) {
      nodes.outline.style.visibility = 'visible'
      nodes.outline.style.clipPath = frame.outlineClipPath
    } else {
      nodes.outline.style.visibility = 'hidden'
    }
  }

  if (nodes.railSlot) {
    nodes.railSlot.style.visibility = frame.railVisible ? 'visible' : 'hidden'
  }
  if (nodes.railGroup) {
    nodes.railGroup.style.clipPath =
      frame.railClipTop > 0.5 || frame.railClipBottom > 0.5
        ? `inset(${frame.railClipTop}px 0px ${frame.railClipBottom}px 0px)`
        : ''
  }
  if (nodes.botsHeader) {
    nodes.botsHeader.style.clipPath =
      frame.botsHeaderLeftClip > 0 ? `inset(0px 0px 0px ${frame.botsHeaderLeftClip}px)` : ''
  }

  if (nodes.movingToggle) {
    nodes.movingToggle.style.transition = 'none'
    nodes.movingToggle.style.inlineSize = `${frame.toggleSize.toFixed(2)}px`
    nodes.movingToggle.style.blockSize = `${frame.toggleSize.toFixed(2)}px`
    nodes.movingToggle.style.transform = `translate3d(${frame.toggleX.toFixed(2)}px, ${frame.toggleY.toFixed(2)}px, 0)`
    nodes.movingToggle.toggleAttribute('data-sidebar-toggle-landed', frame.h < 0.15)
  }

  if (nodes.toggleRoll) {
    nodes.toggleRoll.style.transition = 'none'
    nodes.toggleRoll.style.transform = `rotate(${frame.toggleRollDeg.toFixed(2)}deg)`
  }

  if (nodes.rollingSearch) {
    nodes.rollingSearch.style.transition = 'none'
    nodes.rollingSearch.style.clipPath = `inset(0 ${frame.searchRightClip.toFixed(1)}px 0 0 round 9999px)`
  }

  const totalRows = nodes.rows.length
  for (let i = 0; i < totalRows; i += 1) {
    const dy = computeSidebarRowTranslateY(i, totalRows, frame.p)
    nodes.rows[i].style.translate = `0 ${dy.toFixed(2)}px`
  }
}
