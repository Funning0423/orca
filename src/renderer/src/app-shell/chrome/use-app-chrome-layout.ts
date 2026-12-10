import { hasMacTrafficLights } from './app-window-chrome'
import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { SYNC_FIT_PANES_EVENT } from '@/constants/terminal'
import { canShowRightSidebarForView } from '@/components/right-sidebar/visibility/right-sidebar-visibility'
import {
  clampRightSidebarPanelWidth,
  RIGHT_SIDEBAR_MIN_NON_SIDEBAR_AREA,
  RIGHT_SIDEBAR_SIDE_ACTIVITY_BAR_WIDTH
} from '@/components/right-sidebar/layout/right-sidebar-width'
import { useWindowWidth } from '@/components/right-sidebar/layout/use-window-width'
import { isSidebarAnimationInFlight, onSidebarAnimationSettled } from './sidebar-animation-flight'
import { resolveLeftSidebarStyleVariables } from '@/app-shell/appearance/left-sidebar-appearance'
import { resolveLeftTitlebarChromeLayout } from '@/app-shell/chrome/titlebar-left-chrome'
import { selectWorktreeCreationSurfaceShown } from '@/lib/workspace/creation/worktree-creation-surface'
import { useAppStore } from '../../store/index'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../shared/workspace/identity/floating-workspace-id'
import { selectActiveTerminalChromeState } from './active-terminal-chrome-selector'
import {
  APP_RAIL_WIDTH,
  selectAppRailVisible,
  selectRailPageHidesWorkspaceList
} from '../../components/app-rail/app-rail-layout'
import {
  hasRequestedBackgroundTerminalWorktreeMount,
  subscribeBackgroundTerminalWorktreeMountRequests
} from '../../components/terminal/workspace-mounting/background-terminal-worktree-mount'

export type AppChromeLayout = ReturnType<typeof useAppChromeLayout>

function useWorkspaceInlineMargins(): number {
  const [margins, setMargins] = useState(0)
  useLayoutEffect(() => {
    const root = document.documentElement
    const update = (): void => {
      const style = getComputedStyle(root)
      const start = Number.parseFloat(style.getPropertyValue('--workspace-glass-margin-start')) || 0
      const end = Number.parseFloat(style.getPropertyValue('--workspace-glass-margin-end')) || 0
      setMargins(start + end)
    }
    update()
    const observer = new MutationObserver(update)
    observer.observe(root, {
      attributeFilter: [
        'data-liquid-glass-background',
        'data-reduce-effects',
        'data-theme-background'
      ]
    })
    return () => observer.disconnect()
  }, [])
  return margins
}

/** Derive titlebar, tab-strip ownership and surface mount decisions from store state. */
export function useAppChromeLayout() {
  const activeView = useAppStore((s) => s.activeView)
  const savedSidebarOpen = useAppStore((s) => s.sidebarOpen)
  const sidebarWidth = useAppStore((s) => s.sidebarWidth)
  // With the rail on, a rail page fills the width: the list collapses for layout only and the saved state is kept.
  const listHiddenByRailPage = useAppStore(selectRailPageHidesWorkspaceList)
  const sidebarOpen = savedSidebarOpen && !listHiddenByRailPage
  const rightSidebarOpen = useAppStore((s) => s.rightSidebarOpen)
  const rightSidebarWidth = useAppStore((s) => s.rightSidebarWidth)
  const activityBarPosition = useAppStore((s) => s.activityBarPosition)
  const windowWidth = useWindowWidth()
  const workspaceInlineMargins = useWorkspaceInlineMargins()
  const rightSidebarTab = useAppStore((s) => s.rightSidebarTab)
  const rightSidebarExplorerView = useAppStore((s) => s.rightSidebarExplorerView)
  const isFullScreen = useAppStore((s) => s.isFullScreen)
  const settings = useAppStore((s) => s.settings)
  const appRailVisible = useAppStore(selectAppRailVisible)
  // Fold the far-left vertical rail into the quiet single-column sidebar while Chat/Workspaces is open.
  const appRailFoldedIntoSidebar =
    appRailVisible && sidebarOpen && !listHiddenByRailPage && activeView === 'terminal'
  const activePendingCreationId = useAppStore((s) => s.activePendingCreationId)
  // Booleans only: App owns this hook, and raw active ids would re-render the whole app on every workspace switch.
  const { hasActiveWorktree, hasTabBar, activeTabCanExpand, effectiveActiveTabExpanded } =
    useAppStore(
      useShallow((s) => {
        const chrome = selectActiveTerminalChromeState(s)
        return {
          hasActiveWorktree: chrome.activeWorktreeId !== null,
          hasTabBar: chrome.tabCount >= 2,
          activeTabCanExpand: chrome.activeTabCanExpand,
          effectiveActiveTabExpanded: chrome.effectiveActiveTabExpanded
        }
      })
    )
  const backgroundTerminalMountRequested = useSyncExternalStore(
    subscribeBackgroundTerminalWorktreeMountRequests,
    hasRequestedBackgroundTerminalWorktreeMount,
    hasRequestedBackgroundTerminalWorktreeMount
  )

  const leftSidebarStyle = useMemo(() => resolveLeftSidebarStyleVariables(settings), [settings])

  // Floating tabs need workbench unsaved-close/quit protection even without an active workspace.
  const floatingWorkspaceHasTabs = useAppStore(
    (s) => (s.unifiedTabsByWorktree[FLOATING_TERMINAL_WORKTREE_ID]?.length ?? 0) > 0
  )
  const canMountTerminalWorkbenchNow =
    hasActiveWorktree || backgroundTerminalMountRequested || floatingWorkspaceHasTabs
  // Use state so discarded renders cannot leak the mount latch; the OR below covers this render.
  const [hasMountedTerminalWorkbench, setHasMountedTerminalWorkbench] = useState(false)
  if (canMountTerminalWorkbenchNow && !hasMountedTerminalWorkbench) {
    setHasMountedTerminalWorkbench(true)
  }
  // Lazy-mount for tabs, then retain hidden panes through temporary null selection during sleep/shutdown.
  const shouldMountTerminalWorkbench = canMountTerminalWorkbenchNow || hasMountedTerminalWorkbench
  // Creation owns faux chrome throughout; retain the previous workspace without its real chrome.
  const creationLayoutActive = useAppStore(selectWorktreeCreationSurfaceShown)
  const workspaceChromeActive =
    activeView === 'terminal' && hasActiveWorktree && !creationLayoutActive
  const activityWidth = activityBarPosition === 'side' ? RIGHT_SIDEBAR_SIDE_ACTIVITY_BAR_WIDTH : 0
  // Keep the placement while the drawer closes so its exit stays on the same edge.
  const stackRightSidebar =
    workspaceChromeActive &&
    sidebarOpen &&
    windowWidth !== null &&
    windowWidth -
      sidebarWidth -
      activityWidth -
      clampRightSidebarPanelWidth(rightSidebarWidth, windowWidth, activityWidth) -
      workspaceInlineMargins <
      RIGHT_SIDEBAR_MIN_NON_SIDEBAR_AREA
  // Activity/Space own full pages and hide the workspace sidebar.
  const showSidebar =
    activeView !== 'settings' && activeView !== 'activity' && activeView !== 'space'
  // Tasks/Landing keep sidebar-width chrome when open; creation suppresses stacked chrome.
  const stackedSidebarOpen =
    !workspaceChromeActive && !creationLayoutActive && showSidebar && sidebarOpen
  // Creation retains sidebar chrome; workspaceChromeActive gates the workspace tabs.
  const leftTitlebarChromeLayout = resolveLeftTitlebarChromeLayout({
    workspaceChromeActive,
    stackedSidebarOpen,
    creationLayoutActive,
    sidebarOpen
  })

  // Fit terminals before paint in the width-change frame (or right after an animated sidebar flight settles).
  useLayoutEffect(() => {
    if (!isSidebarAnimationInFlight()) {
      window.dispatchEvent(new CustomEvent(SYNC_FIT_PANES_EVENT))
      return
    }
    const unsubscribe = onSidebarAnimationSettled(() => {
      unsubscribe()
      window.dispatchEvent(new CustomEvent(SYNC_FIT_PANES_EVENT))
    })
    return unsubscribe
  }, [sidebarOpen, rightSidebarOpen, stackRightSidebar])

  const titlebarLeftControlsRef = useRef<HTMLDivElement | null>(null)
  const [collapsedSidebarHeaderWidth, setCollapsedSidebarHeaderWidth] = useState(0)
  useLayoutEffect(() => {
    const controls = titlebarLeftControlsRef.current
    // With a native Mac rail the traffic lights and history controls keep their width in both states.
    if (
      !controls ||
      !(leftTitlebarChromeLayout.isFloating || (hasMacTrafficLights && appRailVisible))
    ) {
      return
    }

    let pendingWidth: number | undefined
    if (!isSidebarAnimationInFlight()) {
      setCollapsedSidebarHeaderWidth(controls.getBoundingClientRect().width)
    }
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) {
        return
      }
      const width = entry.borderBoxSize[0]?.inlineSize ?? entry.contentRect.width
      if (isSidebarAnimationInFlight()) {
        pendingWidth = width
      } else {
        setCollapsedSidebarHeaderWidth(width)
      }
    })
    observer.observe(controls, { box: 'border-box' })
    const unsubscribeSettled = onSidebarAnimationSettled(() => {
      // ResizeObserver already measured the header before inert changes dirtied the sidebar tree.
      if (pendingWidth !== undefined && controls.isConnected) {
        setCollapsedSidebarHeaderWidth(pendingWidth)
        pendingWidth = undefined
      }
    })
    return () => {
      unsubscribeSettled()
      observer.disconnect()
    }
  }, [
    appRailVisible,
    isFullScreen,
    settings?.showTitlebarAppName,
    showSidebar,
    leftTitlebarChromeLayout.isFloating
  ])

  return {
    activeView,
    activePendingCreationId,
    activeTabCanExpand,
    appRailFoldedIntoSidebar,
    appRailVisible,
    // The collapsed rail column already owns its symmetric 8 + 36 + 4 = 48px slot; only reserve overflow past it.
    collapsedSidebarHeaderWidth: appRailVisible
      ? Math.max(0, collapsedSidebarHeaderWidth - APP_RAIL_WIDTH)
      : Math.max(0, collapsedSidebarHeaderWidth + 12),
    creationLayoutActive,
    hasActiveWorktree,
    isFullScreen,
    leftSidebarStyle,
    leftTitlebarChromeLayout,
    rightSidebarExplorerView,
    rightSidebarOpen,
    rightSidebarTab,
    shouldMountTerminalWorkbench,
    showSidebar,
    // Keep the pending composer in the same viewport as the workspace it hands off to.
    showRightSidebarControls: canShowRightSidebarForView(activeView),
    showTitlebarAppName: settings?.showTitlebarAppName !== false,
    showTitlebarExpandButton: workspaceChromeActive && !hasTabBar && effectiveActiveTabExpanded,
    // Whether the list shows (the saved state, except collapsed on a rail page).
    sidebarOpen,
    // The user's saved choice and width; rail pages size the titlebar's left segment from them.
    savedSidebarOpen,
    sidebarWidth,
    stackRightSidebar,
    listHiddenByRailPage,
    stackedSidebarOpen,
    // Retained workbench panes need a separate visibility condition.
    terminalWorkbenchVisible: workspaceChromeActive,
    titlebarLeftControlsRef,
    workspaceChromeActive
  }
}
