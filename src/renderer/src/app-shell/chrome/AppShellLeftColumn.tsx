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
import { getUIZoomFactor } from './ui-zoom'
import { useSidebarContentReveal } from './use-sidebar-content-reveal'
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
  const initializedToggle = useRef(false)
  const nativeRail = hasMacTrafficLights && overlayRailMode && layout.workspaceChromeActive
  const railControls = nativeRail && !layout.isFullScreen
  const collapsed = !layout.sidebarOpen
  useSidebarContentReveal(columnRef, layout.sidebarOpen && !layout.listHiddenByRailPage)
  useLayoutEffect(() => {
    const toggle = toggleRef.current
    if (!toggle) {
      initializedToggle.current = false
      return
    }
    if (!collapsed || !initializedToggle.current) {
      toggle.toggleAttribute('data-sidebar-toggle-landed', collapsed)
    }
    initializedToggle.current = true
  }, [collapsed, railControls])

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
    const sync = (): void => {
      const zoom = getUIZoomFactor()
      const box = slot.getBoundingClientRect()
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
    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(slot)
    const theme = new MutationObserver(sync)
    theme.observe(root, {
      attributeFilter: ['class', 'data-liquid-glass-sidebar-ink'],
      attributes: true
    })
    window.addEventListener('resize', sync)
    motion.addEventListener('change', sync)
    return () => {
      observer.disconnect()
      theme.disconnect()
      window.removeEventListener('resize', sync)
      motion.removeEventListener('change', sync)
    }
  }, [collapsed, railControls])

  useLayoutEffect(() => {
    const column = columnRef.current
    const landing = column?.querySelector(
      '[data-sidebar-collapse]:not([data-moving-sidebar-toggle])'
    )
    const stage = landing?.closest('[data-sidebar-motion-stage]')
    if (!railControls || !column || !landing || !stage) {
      return
    }

    const measure = (): void => {
      const { left, top } = column.getBoundingClientRect()
      const transform = getComputedStyle(stage).transform
      const x = transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m41
      const anchor = landing.getBoundingClientRect()
      const openX = anchor.left - left - x
      column.style.setProperty('--sidebar-toggle-open-x', `${openX}px`)
      const slot = column.querySelector('[data-native-close-slot]')?.getBoundingClientRect()
      if (slot && anchor.width > 0) {
        const angle = ((openX - (slot.left - left)) * 360) / (Math.PI * anchor.width)
        column.style.setProperty('--sidebar-toggle-roll', `${-angle}deg`)
      }
      const search = column
        .querySelector('[data-sidebar-search-trigger]:not([data-rolling-sidebar-search])')
        ?.getBoundingClientRect()
      if (search?.width) {
        column.style.setProperty('--sidebar-search-left', `${search.left - left - x}px`)
        column.style.setProperty('--sidebar-search-width', `${search.width}px`)
      }
      if (!collapsed) {
        column.style.setProperty('--sidebar-toggle-top', `${anchor.top - top}px`)
      }
    }
    measure()
    const shell = column.querySelector<HTMLElement>('[data-sidebar-content-shell]')
    // Re-measure via ResizeObserver only during live drag resize or landing-button scale changes;
    // observing width-animating nodes during open/close would thrash layout on every frame.
    const onResize: ResizeObserverCallback = (entries) => {
      const isDragResizing = shell?.getAttribute('data-sidebar-resizing') === 'true'
      if (isDragResizing || entries.some((entry) => entry.target === landing)) {
        measure()
      }
    }
    const observer = new ResizeObserver(onResize)
    observer.observe(landing)
    if (shell) {
      observer.observe(shell)
    }
    return () => observer.disconnect()
  }, [collapsed, layout.sidebarWidth, railControls, searchAllowed])

  useLayoutEffect(() => {
    const column = columnRef.current
    const pill = column?.querySelector<HTMLElement>("[data-app-rail-group='primary']")
    if (!overlayRailMode || !column || !pill) {
      return
    }
    const measure = () => {
      column.style.setProperty('--sidebar-rail-height', `${pill.offsetHeight}px`)
      if (collapsed) {
        return
      }
      const colRect = column.getBoundingClientRect()
      const outlineWidth = colRect.width || layout.sidebarWidth
      if (colRect.height <= 0 || outlineWidth <= 0) {
        return
      }
      const stage = column.querySelector<HTMLElement>('[data-sidebar-motion-stage]')
      const transform = stage ? getComputedStyle(stage).transform : 'none'
      const stageX = transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m41
      const modules = [
        column.querySelector<HTMLElement>('[data-sidebar-bots-split]'),
        column.querySelector<HTMLElement>('[data-sidebar-projects-module]')
      ].filter((el): el is HTMLElement => el !== null && el.offsetHeight > 0 && el.offsetWidth > 0)
      if (modules.length === 0) {
        return
      }
      let minTop = Infinity
      let maxBottom = -Infinity
      let minLeft = Infinity
      let maxRight = -Infinity
      for (const mod of modules) {
        const rect = mod.getBoundingClientRect()
        minTop = Math.min(minTop, rect.top - colRect.top)
        maxBottom = Math.max(maxBottom, rect.bottom - colRect.top)
        minLeft = Math.min(minLeft, rect.left - colRect.left - stageX)
        maxRight = Math.max(maxRight, rect.right - colRect.left - stageX)
      }
      const absorbTop = Math.max(0, minTop)
      const absorbLeft = Math.max(0, minLeft)
      const absorbRight = Math.max(0, outlineWidth - maxRight)
      const absorbBottom = Math.max(0, colRect.height - maxBottom)
      column.style.setProperty('--sidebar-absorb-top', `${absorbTop.toFixed(1)}px`)
      column.style.setProperty('--sidebar-absorb-right', `${absorbRight.toFixed(1)}px`)
      column.style.setProperty('--sidebar-absorb-bottom', `${absorbBottom.toFixed(1)}px`)
      column.style.setProperty('--sidebar-absorb-left', `${absorbLeft.toFixed(1)}px`)
    }
    measure()
    const shell = column.querySelector<HTMLElement>('[data-sidebar-content-shell]')
    let shellTransitioning = false
    const onShellStart = (event: TransitionEvent): void => {
      if (event.target === shell && event.propertyName === 'width') {
        shellTransitioning = true
      }
    }
    const onShellEnd = (event: TransitionEvent): void => {
      if (event.target === shell && event.propertyName === 'width') {
        shellTransitioning = false
        measure()
      }
    }
    shell?.addEventListener('transitionrun', onShellStart)
    shell?.addEventListener('transitionend', onShellEnd)
    shell?.addEventListener('transitioncancel', onShellEnd)
    const observer = new ResizeObserver(() => {
      if (!shellTransitioning || shell?.getAttribute('data-sidebar-resizing') === 'true') {
        measure()
      }
    })
    observer.observe(pill)
    const bots = column.querySelector<HTMLElement>('[data-sidebar-bots-split]')
    const projects = column.querySelector<HTMLElement>('[data-sidebar-projects-module]')
    if (bots) {
      observer.observe(bots)
    }
    if (projects) {
      observer.observe(projects)
    }
    return () => {
      observer.disconnect()
      shell?.removeEventListener('transitionrun', onShellStart)
      shell?.removeEventListener('transitionend', onShellEnd)
      shell?.removeEventListener('transitioncancel', onShellEnd)
    }
  }, [collapsed, layout.sidebarWidth, overlayRailMode])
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
              onTransitionEnd={(event) => {
                if (event.target === event.currentTarget && event.propertyName === 'transform') {
                  event.currentTarget.toggleAttribute('data-sidebar-toggle-landed', collapsed)
                }
              }}
              type="button"
              variant="ghost"
              size="icon-sm"
              data-moving-sidebar-toggle=""
              data-sidebar-collapse={collapsed ? undefined : ''}
              data-app-rail-item={collapsed ? 'workspaces' : undefined}
              aria-label={t('auto.App.e4b9e7dff7', 'Toggle sidebar')}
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
                  <SidebarToggleIcon side="left" size={18} />
                </span>
                <span data-sidebar-toggle-rail-mark="">
                  <Layers size={18} strokeWidth={1.8} />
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
                ? 'absolute top-0 left-0 bottom-0 z-[5] flex min-h-0 w-10 shrink-0 flex-col'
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
