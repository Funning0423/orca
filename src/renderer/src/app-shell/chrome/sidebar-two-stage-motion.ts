import { APP_RAIL_WIDTH } from '@/components/app-rail/app-rail-layout'
import { beginSidebarAnimationFlight, type SidebarFlightHandle } from './sidebar-animation-flight'
import { createLeftColumnHorizontalGlide, type LeftColumnGlideHandle } from './sidebar-column-glide'
import {
  CONTROL_GAP,
  PILL_INSET,
  RAIL_LEFT_GAP,
  RAIL_PILL_WIDTH,
  RAIL_TOP,
  SIDEBAR_PHASE_SPLIT,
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
  botsHeader: HTMLElement | null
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
    botsHeader: column.querySelector<HTMLElement>(
      '[data-sidebar-motion-stage] [data-sidebar-section-header]'
    ),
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
  const shellTop = shellRect.height > 0 ? shellRect.top - colRect.top : RAIL_TOP
  const outlineTop = outlineRect && outlineRect.height > 0 ? outlineRect.top - colRect.top : 0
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
    searchWidth,
    dpr: typeof window !== 'undefined' && window.devicePixelRatio > 0 ? window.devicePixelRatio : 1,
    colTop: colRect.top,
    shellTop,
    outlineTop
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

function clearInlineStyles(nodes: MotionNodes): void {
  clearProps(nodes.shell, ['clip-path', 'transition'])
  clearProps(nodes.stage, ['transform', 'visibility'])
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

function applyFrame(nodes: MotionNodes, frame: TwoStageFrame): void {
  nodes.column.toggleAttribute('data-sidebar-vertical-outline', frame.outlineVisible)
  nodes.shell.style.transition = 'none'
  nodes.shell.style.width = `${frame.shellWidth.toFixed(2)}px`
  nodes.shell.style.clipPath = frame.stageClipPath

  if (nodes.stage) {
    nodes.stage.style.visibility = frame.stageVisible ? 'visible' : 'hidden'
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

export type LeftSidebarTwoStageController = {
  transitionTo: (open: boolean, expandedW: number) => void
  cancel: () => void
}

export function createLeftSidebarTwoStageController(
  column: HTMLElement,
  initialOpen: boolean
): LeftSidebarTwoStageController {
  let progress = initialOpen ? 1 : 0
  let rafId: number | null = null
  let flight: SidebarFlightHandle | null = null
  let columnGlide: LeftColumnGlideHandle | null = null
  let activeNodes: MotionNodes | null = null
  let activeMetrics: SidebarMotionMetrics | null = null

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
    activeMetrics = null
    column.removeAttribute('data-sidebar-animating')
    column.removeAttribute('data-sidebar-vertical-outline')
    if (flight) {
      const handle = flight
      flight = null
      handle.release()
    }
    columnGlide?.clear()
    columnGlide = null
  }

  return {
    transitionTo(open: boolean, expandedW: number) {
      const target = open ? 1 : 0
      const canReuseInFlight =
        rafId !== null &&
        activeNodes !== null &&
        activeMetrics !== null &&
        activeNodes.shell.isConnected &&
        activeMetrics.expandedW === expandedW
      const nodes = canReuseInFlight && activeNodes ? activeNodes : collectNodes(column)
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
      const metrics =
        canReuseInFlight && activeMetrics ? activeMetrics : readMetrics(nodes, expandedW)
      activeMetrics = metrics
      const currentShellW =
        nodes.shell.getBoundingClientRect().width ||
        (startProgress > SIDEBAR_PHASE_SPLIT ? expandedW : APP_RAIL_WIDTH)
      if (!columnGlide && (open || startProgress > SIDEBAR_PHASE_SPLIT)) {
        columnGlide = createLeftColumnHorizontalGlide(expandedW, currentShellW)
      }
      if (!flight) {
        flight = beginSidebarAnimationFlight('left')
      }
      if (open || startProgress > SIDEBAR_PHASE_SPLIT) {
        flight.ensureChatWidthLock()
      }
      column.setAttribute('data-sidebar-animating', 'true')
      const startFrame = computeSidebarTwoStageFrame(startProgress, metrics)
      applyFrame(nodes, startFrame)
      columnGlide?.apply(startFrame.h)

      const duration = Math.max(120, distance * FULL_DURATION_MS)
      const startTime = performance.now()
      const step = (now: number): void => {
        const raw = Math.max(0, Math.min(1, (now - startTime) / duration))
        progress = startProgress + (target - startProgress) * raw
        const frame = computeSidebarTwoStageFrame(progress, metrics)
        applyFrame(nodes, frame)
        columnGlide?.apply(frame.h)
        if (!open && progress <= SIDEBAR_PHASE_SPLIT) {
          flight?.releaseChatWidthLock()
          columnGlide?.clear()
          columnGlide = null
        }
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
    }
  }
}
