import { SidebarSearchButton } from '@/components/sidebar/chrome/SidebarSearchButton'
import { selectActivityInboxEnabled } from '@/lib/activity-center-enabled'
import { Layers } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SidebarToggleIcon } from '@/components/icons/SidebarToggleIcon'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import { activateListRailItem, navigateFromRail } from '@/components/app-rail/app-rail-navigation'
import { WORKSPACE_LIST_REGION_ID } from '@/components/app-rail/app-rail-layout'
import { Fragment, useLayoutEffect, useRef } from 'react'
import type React from 'react'
import { hasMacTrafficLights } from './app-window-chrome'
import { SidebarTopbarActions } from './SidebarTopbarActions'
import {
  hasRecentSidebarToggleSnapshot,
  registerLeftSidebarPreToggleHook
} from './sidebar-toggle-snapshot'
import { syncLeftColumnControlMetrics } from './sidebar-control-metrics'
import {
  createLeftSidebarTwoStageController,
  type LeftSidebarTwoStageController
} from './sidebar-two-stage-motion'
import { getUIZoomFactor } from './ui-zoom'
import type { AppChromeLayout } from './use-app-chrome-layout'

type LeftColumnLayout = Pick<
  AppChromeLayout,
  | 'appRailVisible'
  | 'showSidebar'
  | 'sidebarOpen'
  | 'sidebarWidth'
  | 'workspaceChromeActive'
  | 'isFullScreen'
  | 'listHiddenByRailPage'
  | 'leftTitlebarChromeLayout'
  | 'leftSidebarStyle'
> & {
  appRailFoldedIntoSidebar?: boolean
}

/**
 * The left titlebar, the optional app rail and the workspace list.
 * Why one keyed slot with the rail on: the list (its focus, local state, and dialogs such as Workspace details with an
 * unsaved draft, plus the Workspace Board) must survive view changes, so with the rail on it always sits in the
 * column's keyed viewport. An active workspace, a rail page or the header mounting must never move it, because moving
 * it would remount it. On a rail page the viewport collapses to zero width.
 * With the rail off the DOM is exactly the plain sidebar layout (the column viewport when the header mounts, else
 * direct). A rail flag flip therefore keeps the list only while the header is mounted; with no header it remounts
 * once. That is accepted: the in-app toggle lives on Settings, where the list is not mounted, and at startup the
 * header is mounted because the list defaults open.
 */
export function AppShellLeftColumn({
  layout,
  titlebarLeftControls,
  rail,
  list
}: {
  layout: LeftColumnLayout
  titlebarLeftControls: React.ReactNode
  rail: React.ReactNode
  list: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const railOn = layout.appRailVisible
  const overlayRailMode = railOn && !layout.listHiddenByRailPage && layout.showSidebar
  const columnRef = useRef<HTMLDivElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const searchAllowed = useAppStore(
    (s) => !(selectActivityInboxEnabled(s) && s.sidebarBody === 'agents')
  )
  const previousSidebarOpen = useRef(layout.sidebarOpen)
  const latestSidebarConfigRef = useRef({
    sidebarOpen: layout.sidebarOpen,
    sidebarWidth: layout.sidebarWidth,
    overlayRailMode,
    listHiddenByRailPage: layout.listHiddenByRailPage
  })
  useLayoutEffect(() => {
    latestSidebarConfigRef.current = {
      sidebarOpen: layout.sidebarOpen,
      sidebarWidth: layout.sidebarWidth,
      overlayRailMode,
      listHiddenByRailPage: layout.listHiddenByRailPage
    }
  }, [layout.listHiddenByRailPage, layout.sidebarOpen, layout.sidebarWidth, overlayRailMode])
  const cachedSlotBoxRef = useRef<{ x: number; y: number; width: number; height: number } | null>(
    null
  )
  const motionControllerRef = useRef<LeftSidebarTwoStageController | null>(null)
  const nativeRail = hasMacTrafficLights && overlayRailMode && layout.workspaceChromeActive
  const railControls = nativeRail && !layout.isFullScreen
  const collapsed = !layout.sidebarOpen
  const topbarSidebarActions = overlayRailMode && layout.workspaceChromeActive && layout.sidebarOpen
  const collapseLabel = t('auto.App.e4b9e7dff7', 'Toggle sidebar')

  useLayoutEffect(() => {
    return registerLeftSidebarPreToggleHook(() => {
      const column = columnRef.current
      const cfg = latestSidebarConfigRef.current
      if (!column) {
        return
      }
      const slot = column.querySelector('[data-native-close-slot]')
      if (slot) {
        const box = slot.getBoundingClientRect()
        cachedSlotBoxRef.current = { x: box.x, y: box.y, width: box.width, height: box.height }
      }
      if (cfg.overlayRailMode && !cfg.listHiddenByRailPage) {
        motionControllerRef.current?.prepareSnapshot(!cfg.sidebarOpen, cfg.sidebarWidth)
      }
    })
  }, [])

  useLayoutEffect(() => {
    if (!hasMacTrafficLights) {
      return
    }
    const root = document.documentElement
    const slot = columnRef.current?.querySelector('[data-native-close-slot]')
    if (!railControls || !slot) {
      window.api.ui.syncTrafficLights(getUIZoomFactor(), null)
      return
    }

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let previous = ''
    const sync = (allowCachedBox = false): void => {
      const zoom = getUIZoomFactor()
      const box =
        allowCachedBox && cachedSlotBoxRef.current && hasRecentSidebarToggleSnapshot('left')
          ? cachedSlotBoxRef.current
          : slot.getBoundingClientRect()
      cachedSlotBoxRef.current = { x: box.x, y: box.y, width: box.width, height: box.height }
      const ink = root.dataset.liquidGlassSidebarInk
      const rail = {
        collapsed,
        animate: !motion.matches,
        x: box.x + box.width / 2,
        y: box.y + box.height / 2,
        lightInk: ink ? ink === 'light' : root.classList.contains('dark')
      }
      const key = JSON.stringify([zoom, rail])
      if (key !== previous) {
        previous = key
        window.api.ui.syncTrafficLights(zoom, rail)
      }
    }
    sync(true)
    const syncLive = (): void => sync(false)
    const observer = new ResizeObserver(syncLive)
    observer.observe(slot)
    const theme = new MutationObserver(syncLive)
    theme.observe(root, {
      attributeFilter: ['class', 'data-liquid-glass-sidebar-ink'],
      attributes: true
    })
    window.addEventListener('resize', syncLive)
    motion.addEventListener('change', syncLive)
    return () => {
      observer.disconnect()
      theme.disconnect()
      window.removeEventListener('resize', syncLive)
      motion.removeEventListener('change', syncLive)
    }
  }, [collapsed, railControls])

  useLayoutEffect(() => {
    const column = columnRef.current
    if (!railControls || !column) {
      return
    }
    const measure = (): void => {
      syncLeftColumnControlMetrics(column, collapsed, layout.sidebarWidth)
    }
    if (!hasRecentSidebarToggleSnapshot('left')) {
      measure()
    }
    const landing = column.querySelector(
      '[data-sidebar-collapse]:not([data-moving-sidebar-toggle])'
    )
    const shell = column.querySelector<HTMLElement>('[data-sidebar-content-shell]')
    const onResize: ResizeObserverCallback = (entries) => {
      const isDragResizing = shell?.getAttribute('data-sidebar-resizing') === 'true'
      if (isDragResizing || (landing && entries.some((entry) => entry.target === landing))) {
        measure()
      }
    }
    const observer = new ResizeObserver(onResize)
    if (landing) {
      observer.observe(landing)
    }
    if (shell) {
      observer.observe(shell)
    }
    return () => observer.disconnect()
  }, [collapsed, layout.sidebarWidth, railControls, searchAllowed])

  useLayoutEffect(() => {
    columnRef.current?.style.setProperty('--sidebar-expanded-width', `${layout.sidebarWidth}px`)
  }, [layout.sidebarWidth])

  useLayoutEffect(() => {
    const column = columnRef.current
    const pill = column?.querySelector<HTMLElement>("[data-app-rail-group='primary']")
    if (!overlayRailMode || !column || !pill) {
      return
    }
    const measure = (): void => {
      column.style.setProperty('--sidebar-rail-height', `${pill.offsetHeight}px`)
      const firstButton = pill.querySelector<HTMLElement>("[data-app-rail-item='workspaces']")
      if (firstButton) {
        const colRect = column.getBoundingClientRect()
        const btnRect = firstButton.getBoundingClientRect()
        if (btnRect.height > 0) {
          column.style.setProperty(
            '--sidebar-rail-first-top',
            `${(btnRect.top - colRect.top).toFixed(1)}px`
          )
        }
      }
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(pill)
    return () => observer.disconnect()
  }, [overlayRailMode])

  useLayoutEffect(() => {
    const column = columnRef.current
    const shell = column?.querySelector<HTMLElement>('[data-sidebar-content-shell]') ?? null
    if (!column || !overlayRailMode) {
      motionControllerRef.current?.cancel()
      motionControllerRef.current = null
      if (shell) {
        delete shell.dataset.sidebarWidthOwner
      }
      return
    }
    if (shell) {
      shell.dataset.sidebarWidthOwner = 'external'
    }
    const controller = createLeftSidebarTwoStageController(column, previousSidebarOpen.current)
    motionControllerRef.current = controller
    return () => {
      controller.cancel()
      if (shell) {
        delete shell.dataset.sidebarWidthOwner
      }
      if (motionControllerRef.current === controller) {
        motionControllerRef.current = null
      }
    }
  }, [overlayRailMode])

  useLayoutEffect(() => {
    if (previousSidebarOpen.current === layout.sidebarOpen) {
      return
    }
    previousSidebarOpen.current = layout.sidebarOpen
    if (!overlayRailMode || layout.listHiddenByRailPage) {
      motionControllerRef.current?.cancel()
      return
    }
    motionControllerRef.current?.transitionTo(layout.sidebarOpen, layout.sidebarWidth)
  }, [layout.listHiddenByRailPage, layout.sidebarOpen, layout.sidebarWidth, overlayRailMode])

  useLayoutEffect(() => {
    const toggle = toggleRef.current
    if (toggle && !columnRef.current?.hasAttribute('data-sidebar-animating')) {
      toggle.toggleAttribute('data-sidebar-toggle-landed', collapsed)
    }
  }, [collapsed, railControls])
  const showVerticalRail = railOn && (!layout.appRailFoldedIntoSidebar || overlayRailMode)
  const { shouldMount, isFloating } = layout.leftTitlebarChromeLayout
  const listInColumn = layout.showSidebar && (railOn || shouldMount)
  const listDirect = layout.showSidebar && !railOn && !shouldMount
  // The header follows the chrome layout, not the list's slot: with the rail on the list is always in the column.
  const header =
    listInColumn && shouldMount ? (
      <div
        key="titlebar-left"
        // The floating header covers the center border; restore the seam and size to its own controls.
        className={
          railOn
            ? // Why: first in the DOM so Tab follows the screen (titlebar, rail, list); spans rail and list from this
              // column's live width, so drag resizes still track.
              `titlebar-left absolute top-0 left-0 z-20${
                isFloating ? ' titlebar-left-floating w-max' : ' right-0'
              }`
            : `titlebar-left${
                isFloating ? ' titlebar-left-floating absolute top-0 left-0 z-20 w-max' : ''
              }`
        }
        style={
          railOn
            ? layout.sidebarOpen
              ? layout.leftSidebarStyle
              : undefined
            : {
                // Why: custom sidebar appearances are scoped to the sidebar root; mirror those vars onto the header in the same left-column panel.
                ...(layout.sidebarOpen ? layout.leftSidebarStyle : undefined),
                // Why: size from the wrapper's live width so the header tracks in-flight drag resizes (persisted to Zustand only on mouseup).
                width: layout.sidebarOpen ? '100%' : undefined
              }
        }
      >
        {titlebarLeftControls}
        {topbarSidebarActions ? (
          <SidebarTopbarActions searchAllowed={searchAllowed} collapseLabel={collapseLabel} />
        ) : null}
      </div>
    ) : null
  const column =
    railOn || listInColumn ? (
      // Remove the collapsed header from flex layout so panes reclaim the left edge.
      <div
        key="left-column"
        ref={columnRef}
        // Rail pages' ⌘F treats focus left here (rail, list, left titlebar) as page focus.
        data-app-left-column=""
        data-macos-rail-controls={railControls ? '' : undefined}
        data-sidebar-open={layout.sidebarOpen ? '' : undefined}
        className={
          railOn
            ? 'relative flex min-h-0 shrink-0 flex-row'
            : `flex min-h-0 flex-col shrink-0${layout.sidebarOpen ? '' : ' relative overflow-visible'}`
        }
        style={layout.sidebarOpen ? layout.leftSidebarStyle : undefined}
      >
        {header}
        {railControls ? (
          <>
            <span data-native-close-slot="" aria-hidden />
            <span data-native-close-divider="" aria-hidden />
            {searchAllowed ? <SidebarSearchButton rolling inert={collapsed} /> : null}
            <Button
              ref={toggleRef}
              type="button"
              variant="ghost"
              size="icon-sm"
              data-moving-sidebar-toggle=""
              data-sidebar-collapse={collapsed ? undefined : ''}
              data-app-rail-item={collapsed ? 'workspaces' : undefined}
              aria-label={collapseLabel}
              aria-expanded={!collapsed}
              aria-controls={WORKSPACE_LIST_REGION_ID}
              onClick={() => {
                if (collapsed) {
                  navigateFromRail(() => activateListRailItem(useAppStore, 'workspaces'))
                } else {
                  useAppStore.getState().setSidebarOpen(false)
                }
              }}
            >
              <span data-sidebar-toggle-roll="" aria-hidden>
                <span data-sidebar-toggle-panel-mark="">
                  <SidebarToggleIcon side="left" size={16} />
                </span>
                <span data-sidebar-toggle-rail-mark="">
                  <Layers size={16} strokeWidth={1.8} />
                </span>
              </span>
            </Button>
          </>
        ) : null}
        {overlayRailMode ? (
          <div aria-hidden data-sidebar-glass-outline="" style={{ width: layout.sidebarWidth }} />
        ) : null}
        {showVerticalRail ? (
          // One stable position across views so a page switch never remounts the rail and drops keyboard focus.
          <div
            key="app-rail"
            data-app-rail-slot={overlayRailMode ? 'overlay' : 'inline'}
            data-app-rail-visible={overlayRailMode && layout.sidebarOpen ? 'false' : 'true'}
            inert={(overlayRailMode && layout.sidebarOpen) || undefined}
            aria-hidden={(overlayRailMode && layout.sidebarOpen) || undefined}
            className={
              overlayRailMode
                ? 'absolute top-0 left-0 bottom-0 z-[5] flex min-h-0 shrink-0 flex-col'
                : 'flex min-h-0 shrink-0 flex-col'
            }
          >
            {/* The left titlebar covers this gap so the traffic-light row spans rail and list. */}
            {shouldMount ? <div className="h-(--app-header-height) shrink-0" /> : null}
            {rail}
          </div>
        ) : null}
        {listInColumn ? (
          // Keep a shrinkable flex viewport below the fixed header so the sidebar can scroll.
          <div
            key="worktree-list"
            // Rail-on only, so the flag-off DOM stays exactly the plain layout.
            data-left-column-list={railOn ? '' : undefined}
            className={
              railOn
                ? `flex min-h-0 shrink-0${
                    layout.listHiddenByRailPage
                      ? ' w-0 overflow-hidden'
                      : ' mt-(--app-header-height)'
                  }`
                : 'flex min-h-0 flex-1'
            }
          >
            {list}
          </div>
        ) : null}
      </div>
    ) : null
  return (
    <>
      {column}
      {listDirect ? <Fragment key="worktree-list-direct">{list}</Fragment> : null}
    </>
  )
}
