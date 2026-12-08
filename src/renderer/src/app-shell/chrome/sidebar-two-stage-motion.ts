import { APP_RAIL_WIDTH } from '@/components/app-rail/app-rail-layout'
import { beginSidebarAnimationFlight, endSidebarAnimationFlight } from './sidebar-animation-flight'

const PHASE_SPLIT = 0.45
const FULL_DURATION_MS = 440
const RAIL_LEFT_GAP = 8
const RAIL_TOP = 48
const RAIL_PILL_WIDTH = 32
const PILL_INSET = 3
const ITEM_SIZE = 26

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

function easeShell(t: number): number {
  return cubicBezierSample(0.32, 0.72, 0, 1, t)
}

type MotionNodes = {
  column: HTMLElement
  shell: HTMLElement
  stage: HTMLElement | null
  outline: HTMLElement | null
  railSlot: HTMLElement | null
  movingToggle: HTMLElement | null
  toggleRoll: HTMLElement | null
  rollingSearch: HTMLElement | null
}

type MotionMetrics = {
  expandedW: number
  outlineRectW: number
  outlineRectH: number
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

function collectNodes(column: HTMLElement): MotionNodes | null {
  const shell = column.querySelector<HTMLElement>('[data-sidebar-content-shell]')
  if (!shell) {
    return null
  }
  const movingToggle = column.querySelector<HTMLElement>('[data-moving-sidebar-toggle]')
  return {
    column,
    shell,
    stage: column.querySelector<HTMLElement>('[data-sidebar-motion-stage]'),
    outline: column.querySelector<HTMLElement>('[data-sidebar-glass-outline]'),
    railSlot: column.querySelector<HTMLElement>("[data-app-rail-slot='overlay']"),
    movingToggle,
    toggleRoll: movingToggle?.querySelector<HTMLElement>('[data-sidebar-toggle-roll]') ?? null,
    rollingSearch: column.querySelector<HTMLElement>('[data-rolling-sidebar-search]')
  }
}

function measureContentHeight(column: HTMLElement, fallbackH: number, railH: number): number {
  const colRect = column.getBoundingClientRect()
  const modules = [
    column.querySelector<HTMLElement>('[data-sidebar-bots-split]'),
    column.querySelector<HTMLElement>('[data-sidebar-projects-module]')
  ].filter((el): el is HTMLElement => el !== null && el.offsetHeight > 0)
  let maxBottom = 0
  for (const mod of modules) {
    const rect = mod.getBoundingClientRect()
    maxBottom = Math.max(maxBottom, rect.bottom - colRect.top)
  }
  if (maxBottom <= RAIL_TOP + railH) {
    return Math.max(railH, fallbackH)
  }
  return Math.min(colRect.height - RAIL_LEFT_GAP - RAIL_TOP, Math.max(railH, maxBottom - RAIL_TOP))
}

function readMetrics(nodes: MotionNodes, expandedW: number): MotionMetrics {
  const style = getComputedStyle(nodes.column)
  const outlineRect = nodes.outline?.getBoundingClientRect()
  const outlineRectW = outlineRect?.width || expandedW
  const outlineRectH = outlineRect?.height || nodes.column.getBoundingClientRect().height
  const railH = Number.parseFloat(style.getPropertyValue('--sidebar-rail-height')) || 192
  const contentH = measureContentHeight(
    nodes.column,
    Math.max(railH, outlineRectH - RAIL_TOP - RAIL_LEFT_GAP),
    railH
  )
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
    Math.max(0, openX - 6 - searchLeft)
  return {
    expandedW,
    outlineRectW,
    outlineRectH,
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
}

function applyProgress(nodes: MotionNodes, metrics: MotionMetrics, p: number): void {
  const clamped = Math.max(0, Math.min(1, p))
  const inVertical = clamped <= PHASE_SPLIT
  const v = inVertical ? easeShell(clamped / PHASE_SPLIT) : 1
  const h = inVertical ? 0 : easeShell((clamped - PHASE_SPLIT) / (1 - PHASE_SPLIT))

  const curWidth = APP_RAIL_WIDTH + (metrics.expandedW - APP_RAIL_WIDTH) * h
  nodes.shell.style.transition = 'none'
  nodes.shell.style.width = `${curWidth.toFixed(2)}px`
  nodes.shell.style.clipPath = h > 0 && h < 1 ? 'inset(0 4px 0 8px round 16px)' : ''

  if (nodes.outline) {
    if (inVertical) {
      const curH = metrics.railH + (metrics.contentH - metrics.railH) * v
      const rightInset = Math.max(0, metrics.outlineRectW - RAIL_LEFT_GAP - RAIL_PILL_WIDTH)
      const bottomInset = Math.max(0, metrics.outlineRectH - RAIL_TOP - curH)
      nodes.outline.style.visibility = 'visible'
      nodes.outline.style.clipPath = `inset(${RAIL_TOP}px ${rightInset.toFixed(1)}px ${bottomInset.toFixed(1)}px ${RAIL_LEFT_GAP}px round 16px)`
    } else {
      // Hand off cleanly to independent Bots/Projects frosted module plates (zero blank-area backdrop slab).
      nodes.outline.style.visibility = 'hidden'
    }
  }

  if (nodes.railSlot) {
    nodes.railSlot.style.visibility = inVertical ? 'visible' : 'hidden'
  }

  if (nodes.stage) {
    if (inVertical) {
      nodes.stage.style.visibility = 'hidden'
      nodes.stage.style.transform = `translate3d(${-(metrics.expandedW - APP_RAIL_WIDTH)}px, 0, 0)`
    } else {
      const slideX = -(1 - h) * (metrics.expandedW - APP_RAIL_WIDTH)
      nodes.stage.style.visibility = 'visible'
      nodes.stage.style.transform = `translate3d(${slideX.toFixed(2)}px, 0, 0)`
    }
  }

  const tx = metrics.railItemX + (metrics.openX - metrics.railItemX) * h
  if (nodes.movingToggle) {
    const ty = metrics.railItemY + (metrics.openY - metrics.railItemY) * h
    const size = ITEM_SIZE + (RAIL_PILL_WIDTH - ITEM_SIZE) * h
    nodes.movingToggle.style.transition = 'none'
    nodes.movingToggle.style.inlineSize = `${size.toFixed(2)}px`
    nodes.movingToggle.style.blockSize = `${size.toFixed(2)}px`
    nodes.movingToggle.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0)`
    nodes.movingToggle.toggleAttribute('data-sidebar-toggle-landed', h < 0.15)
  }

  if (nodes.toggleRoll) {
    const deg = metrics.rollDeg * (1 - h)
    nodes.toggleRoll.style.transition = 'none'
    nodes.toggleRoll.style.transform = `rotate(${deg.toFixed(2)}deg)`
  }

  if (nodes.rollingSearch) {
    const visibleRight = Math.max(0, tx - 6 - metrics.searchLeft)
    const rightClipPx = Math.max(0, metrics.searchWidth - visibleRight)
    nodes.rollingSearch.style.transition = 'none'
    nodes.rollingSearch.style.clipPath = `inset(0 ${rightClipPx.toFixed(1)}px 0 0 round 9999px)`
  }

  nodes.column.setAttribute('data-sidebar-motion-progress', clamped.toFixed(3))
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
  let inFlight = false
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
    column.removeAttribute('data-sidebar-motion')
    column.removeAttribute('data-sidebar-animating')
    column.removeAttribute('data-sidebar-motion-progress')
    if (inFlight) {
      inFlight = false
      endSidebarAnimationFlight('left')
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
      activeNodes = nodes
      const startProgress = progress
      const distance = Math.abs(target - startProgress)
      if (distance < 0.001) {
        progress = target
        stopFlight(open, expandedW)
        return
      }
      const metrics = readMetrics(nodes, expandedW)
      if (!inFlight) {
        inFlight = true
        beginSidebarAnimationFlight('left')
      }
      column.setAttribute('data-sidebar-motion', open ? 'expanding' : 'collapsing')
      column.setAttribute('data-sidebar-animating', 'true')
      // Apply the exact current frame synchronously before first paint so mid-flight reversals never snap.
      applyProgress(nodes, metrics, startProgress)

      const duration = Math.max(120, distance * FULL_DURATION_MS)
      const startTime = performance.now()
      const step = (now: number): void => {
        const raw = Math.min(1, (now - startTime) / duration)
        progress = startProgress + (target - startProgress) * raw
        applyProgress(nodes, metrics, progress)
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
