import { APP_RAIL_WIDTH } from '@/components/app-rail/app-rail-layout'
import { beginSidebarAnimationFlight } from './sidebar-animation-flight'
import {
  CONTROL_GAP,
  PILL_INSET,
  RAIL_LEFT_GAP,
  RAIL_PILL_WIDTH,
  RAIL_TOP,
  computeSidebarContentHeight,
  computeSidebarRowTranslateY,
  computeSidebarTwoStageFrame,
  type SidebarMotionMetrics,
  type TwoStageFrame
} from './sidebar-two-stage-geometry'
import { collectSidebarRevealRows } from './use-sidebar-content-reveal'

const FULL_DURATION_MS = 440

type MotionNodes = {
  column: HTMLElement
  shell: HTMLElement
  stage: HTMLElement | null
  outline: HTMLElement | null
  railSlot: HTMLElement | null
  railGroup: HTMLElement | null
  movingToggle: HTMLElement | null
  toggleRoll: HTMLElement | null
  rollingSearch: HTMLElement | null
  rows: HTMLElement[]
}

function collectNodes(column: HTMLElement): MotionNodes | null {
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
    movingToggle,
    toggleRoll: movingToggle?.querySelector<HTMLElement>('[data-sidebar-toggle-roll]') ?? null,
    rollingSearch: column.querySelector<HTMLElement>('[data-rolling-sidebar-search]'),
    rows: collectSidebarRevealRows(column)
  }
}

function readMetrics(nodes: MotionNodes, expandedW: number): SidebarMotionMetrics {
  const style = getComputedStyle(nodes.column)
  const colRect = nodes.column.getBoundingClientRect()
  const outlineRect = nodes.outline?.getBoundingClientRect()
  const outlineRectW = outlineRect?.width || expandedW
  const outlineRectH = outlineRect?.height || colRect.height
  const shellRect = nodes.shell.getBoundingClientRect()
  const shellH = shellRect.height || Math.max(0, colRect.height - RAIL_TOP)
  const railH = Number.parseFloat(style.getPropertyValue('--sidebar-rail-height')) || 192
  const moduleBottoms: number[] = []
  for (const sel of ['[data-sidebar-bots-split]', '[data-sidebar-projects-module]']) {
    const el = nodes.column.querySelector<HTMLElement>(sel)
    if (el && el.offsetHeight > 0) {
      moduleBottoms.push(el.getBoundingClientRect().bottom - colRect.top)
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
    searchWidth
  }
}

function clearInlineStyles(nodes: MotionNodes): void {
  nodes.shell.style.removeProperty('clip-path')
  nodes.shell.style.removeProperty('transition')
  if (nodes.stage) {
    nodes.stage.style.removeProperty('transform')
    nodes.stage.style.removeProperty('visibility')
  }
  if (nodes.outline) {
    nodes.outline.style.removeProperty('clip-path')
    nodes.outline.style.removeProperty('visibility')
  }
  if (nodes.railSlot) {
    nodes.railSlot.style.removeProperty('visibility')
  }
  if (nodes.railGroup) {
    nodes.railGroup.style.removeProperty('clip-path')
  }
  if (nodes.movingToggle) {
    nodes.movingToggle.style.removeProperty('transform')
    nodes.movingToggle.style.removeProperty('inline-size')
    nodes.movingToggle.style.removeProperty('block-size')
    nodes.movingToggle.style.removeProperty('transition')
  }
  if (nodes.toggleRoll) {
    nodes.toggleRoll.style.removeProperty('transform')
    nodes.toggleRoll.style.removeProperty('transition')
  }
  if (nodes.rollingSearch) {
    nodes.rollingSearch.style.removeProperty('clip-path')
    nodes.rollingSearch.style.removeProperty('transition')
  }
  for (const row of nodes.rows) {
    row.style.removeProperty('translate')
  }
}

function applyFrame(nodes: MotionNodes, frame: TwoStageFrame): void {
  nodes.shell.style.transition = 'none'
  nodes.shell.style.width = `${frame.shellWidth.toFixed(2)}px`
  nodes.shell.style.clipPath =
    frame.p > 0 && frame.p < 1
      ? `inset(0px 4px ${frame.stageBottomInset.toFixed(1)}px 8px round 16px 16px ${frame.stageBottomRadius.toFixed(1)}px ${frame.stageBottomRadius.toFixed(1)}px)`
      : ''

  if (nodes.stage) {
    nodes.stage.style.visibility = frame.stageVisible ? 'visible' : 'hidden'
    nodes.stage.style.transform = 'translate3d(0, 0, 0)'
  }

  if (nodes.outline) {
    if (frame.outlineVisible) {
      nodes.outline.style.visibility = 'visible'
      nodes.outline.style.clipPath = `inset(${frame.outlineTopInset.toFixed(1)}px ${frame.outlineRightInset.toFixed(1)}px ${frame.outlineBottomInset.toFixed(1)}px ${RAIL_LEFT_GAP}px round ${frame.outlineTopRadius.toFixed(1)}px ${frame.outlineTopRadius.toFixed(1)}px 16px 16px)`
    } else {
      nodes.outline.style.visibility = 'hidden'
    }
  }

  if (nodes.railSlot) {
    nodes.railSlot.style.visibility = frame.railVisible ? 'visible' : 'hidden'
  }
  if (nodes.railGroup) {
    nodes.railGroup.style.clipPath =
      frame.railClipTop > 0.5 ? `inset(${frame.railClipTop.toFixed(1)}px 0px 0px 0px)` : ''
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

export type LeftSidebarTwoStageController = {
  transitionTo: (open: boolean, expandedW: number) => void
  cancel: () => void
  getProgress: () => number
}

export function createLeftSidebarTwoStageController(
  column: HTMLElement,
  initialOpen: boolean
): LeftSidebarTwoStageController {
  let progress = initialOpen ? 1 : 0
  let rafId: number | null = null
  let releaseFlight: (() => void) | null = null
  let activeNodes: MotionNodes | null = null

  const stopFlight = (finalOpen?: boolean, expandedW?: number): void => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId)
      rafId = null
    }
    if (activeNodes) {
      clearInlineStyles(activeNodes)
      if (finalOpen !== undefined && expandedW !== undefined) {
        activeNodes.shell.style.width = finalOpen ? `${expandedW}px` : `${APP_RAIL_WIDTH}px`
      }
      if (activeNodes.movingToggle && finalOpen !== undefined) {
        activeNodes.movingToggle.toggleAttribute('data-sidebar-toggle-landed', !finalOpen)
      }
    }
    column.removeAttribute('data-sidebar-animating')
    if (releaseFlight) {
      const release = releaseFlight
      releaseFlight = null
      release()
    }
  }

  return {
    transitionTo(open: boolean, expandedW: number) {
      const target = open ? 1 : 0
      const nodes = collectNodes(column)
      if (!nodes || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        progress = target
        activeNodes = nodes
        stopFlight(open, expandedW)
        return
      }
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
        rafId = null
      }
      if (activeNodes && activeNodes !== nodes) {
        clearInlineStyles(activeNodes)
      }
      activeNodes = nodes
      const startProgress = progress
      const distance = Math.abs(target - startProgress)
      if (distance < 0.001) {
        progress = target
        stopFlight(open, expandedW)
        return
      }
      const metrics = readMetrics(nodes, expandedW)
      if (!releaseFlight) {
        releaseFlight = beginSidebarAnimationFlight('left')
      }
      column.setAttribute('data-sidebar-animating', 'true')
      applyFrame(nodes, computeSidebarTwoStageFrame(startProgress, metrics))

      const duration = Math.max(120, distance * FULL_DURATION_MS)
      const startTime = performance.now()
      const step = (now: number): void => {
        const raw = Math.min(1, (now - startTime) / duration)
        progress = startProgress + (target - startProgress) * raw
        applyFrame(nodes, computeSidebarTwoStageFrame(progress, metrics))
        if (raw < 1) {
          rafId = window.requestAnimationFrame(step)
        } else {
          progress = target
          stopFlight(open, expandedW)
        }
      }
      rafId = window.requestAnimationFrame(step)
    },
    cancel() {
      stopFlight()
    },
    getProgress() {
      return progress
    }
  }
}
