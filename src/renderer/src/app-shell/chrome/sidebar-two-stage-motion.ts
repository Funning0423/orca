import { APP_RAIL_WIDTH } from '@/components/app-rail/app-rail-layout'
import {
  beginSidebarAnimationFlight,
  hasLockedChatColumns,
  type SidebarFlightHandle
} from './sidebar-animation-flight'
import {
  consumePremeasuredChatColumnWidths,
  measureVisibleChatColumnWidths
} from './sidebar-toggle-snapshot'
import { createLeftColumnHorizontalGlide, type LeftColumnGlideHandle } from './sidebar-column-glide'
import {
  applySidebarTwoStageFrame,
  clearSidebarTwoStageInlineStyles,
  collectSidebarTwoStageNodes,
  readSidebarTwoStageMetrics,
  type SidebarTwoStageDomNodes
} from './sidebar-two-stage-dom'
import {
  SIDEBAR_PHASE_SPLIT,
  computeSidebarTwoStageFrame,
  type SidebarMotionMetrics
} from './sidebar-two-stage-geometry'

const FULL_DURATION_MS = 440
const SNAPSHOT_MAX_AGE_MS = 80

export type LeftSidebarTwoStageController = {
  prepareSnapshot: (nextOpen: boolean, expandedW: number) => void
  transitionTo: (open: boolean, expandedW: number) => void
  cancel: () => void
}

type PreparedTransitionSnapshot = {
  ts: number
  nextOpen: boolean
  expandedW: number
  nodes: SidebarTwoStageDomNodes
  metrics: SidebarMotionMetrics
  shellWidth: number
  glide: LeftColumnGlideHandle | null
}

export function createLeftSidebarTwoStageController(
  column: HTMLElement,
  initialOpen: boolean
): LeftSidebarTwoStageController {
  let progress = initialOpen ? 1 : 0
  let rafId: number | null = null
  let flight: SidebarFlightHandle | null = null
  let columnGlide: LeftColumnGlideHandle | null = null
  let activeNodes: SidebarTwoStageDomNodes | null = null
  let activeMetrics: SidebarMotionMetrics | null = null
  let preparedSnapshot: PreparedTransitionSnapshot | null = null

  const stopFlight = (finalOpen?: boolean, expandedW?: number): void => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId)
      rafId = null
    }
    if (activeNodes) {
      clearSidebarTwoStageInlineStyles(activeNodes)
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
    prepareSnapshot(nextOpen: boolean, expandedW: number) {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        preparedSnapshot = null
        return
      }
      const canReuseInFlight =
        rafId !== null &&
        activeNodes !== null &&
        activeMetrics !== null &&
        activeNodes.shell.isConnected &&
        activeMetrics.expandedW === expandedW
      const nodes =
        canReuseInFlight && activeNodes ? activeNodes : collectSidebarTwoStageNodes(column)
      if (!nodes) {
        preparedSnapshot = null
        return
      }
      const measured =
        canReuseInFlight && activeMetrics
          ? {
              metrics: activeMetrics,
              shellWidth: computeSidebarTwoStageFrame(progress, activeMetrics).shellWidth
            }
          : readSidebarTwoStageMetrics(nodes, expandedW)
      const currentShellW =
        measured.shellWidth || (progress > SIDEBAR_PHASE_SPLIT ? expandedW : APP_RAIL_WIDTH)
      const needsGlide = !columnGlide && (nextOpen || progress > SIDEBAR_PHASE_SPLIT)
      preparedSnapshot = {
        ts: performance.now(),
        nextOpen,
        expandedW,
        nodes,
        metrics: measured.metrics,
        shellWidth: currentShellW,
        glide: needsGlide ? createLeftColumnHorizontalGlide(expandedW, currentShellW) : null
      }
    },
    transitionTo(open: boolean, expandedW: number) {
      const target = open ? 1 : 0
      const snap = preparedSnapshot
      preparedSnapshot = null
      const usePrepared =
        snap !== null &&
        snap.nextOpen === open &&
        snap.expandedW === expandedW &&
        snap.nodes.shell.isConnected &&
        performance.now() - snap.ts <= SNAPSHOT_MAX_AGE_MS
      const canReuseInFlight =
        rafId !== null &&
        activeNodes !== null &&
        activeMetrics !== null &&
        activeNodes.shell.isConnected &&
        activeMetrics.expandedW === expandedW
      const nodes = usePrepared
        ? snap.nodes
        : canReuseInFlight && activeNodes
          ? activeNodes
          : collectSidebarTwoStageNodes(column)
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
      const startProgress = progress
      const distance = Math.abs(target - startProgress)
      if (distance < 0.001) {
        if (activeNodes && activeNodes !== nodes) {
          clearSidebarTwoStageInlineStyles(activeNodes)
        }
        activeNodes = nodes
        progress = target
        stopFlight(open, expandedW)
        return
      }
      const prevNodesToClear = activeNodes && activeNodes !== nodes ? activeNodes : null
      const measured = usePrepared
        ? { metrics: snap.metrics, shellWidth: snap.shellWidth }
        : canReuseInFlight && activeMetrics
          ? {
              metrics: activeMetrics,
              shellWidth: computeSidebarTwoStageFrame(startProgress, activeMetrics).shellWidth
            }
          : readSidebarTwoStageMetrics(nodes, expandedW)
      const metrics = measured.metrics
      const currentShellW =
        measured.shellWidth || (startProgress > SIDEBAR_PHASE_SPLIT ? expandedW : APP_RAIL_WIDTH)
      const needsGlide = !columnGlide && (open || startProgress > SIDEBAR_PHASE_SPLIT)
      const nextGlide =
        usePrepared && snap.glide
          ? snap.glide
          : needsGlide
            ? createLeftColumnHorizontalGlide(expandedW, currentShellW)
            : columnGlide
      const premeasuredFromStore = consumePremeasuredChatColumnWidths()
      const premeasuredChatWidths =
        !hasLockedChatColumns() && (!flight || open || startProgress > SIDEBAR_PHASE_SPLIT)
          ? (premeasuredFromStore ?? measureVisibleChatColumnWidths())
          : undefined

      if (prevNodesToClear) {
        clearSidebarTwoStageInlineStyles(prevNodesToClear)
      }
      activeNodes = nodes
      activeMetrics = metrics
      columnGlide = nextGlide
      if (!flight) {
        flight = beginSidebarAnimationFlight('left', premeasuredChatWidths)
      }
      if (open || startProgress > SIDEBAR_PHASE_SPLIT) {
        flight.ensureChatWidthLock(premeasuredChatWidths)
      }
      column.setAttribute('data-sidebar-animating', 'true')
      const startFrame = computeSidebarTwoStageFrame(startProgress, metrics)
      applySidebarTwoStageFrame(nodes, startFrame)
      columnGlide?.apply(startFrame.h)

      const duration = Math.max(120, distance * FULL_DURATION_MS)
      const startTime = performance.now()
      const step = (now: number): void => {
        const raw = Math.max(0, Math.min(1, (now - startTime) / duration))
        progress = startProgress + (target - startProgress) * raw
        const frame = computeSidebarTwoStageFrame(progress, metrics)
        applySidebarTwoStageFrame(nodes, frame)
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
