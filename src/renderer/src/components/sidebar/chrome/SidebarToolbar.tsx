import React from 'react'
import { SidebarSettingsHelpMenu } from './SidebarSettingsHelpMenu'
import { SidebarAppNavigationMenu } from './SidebarAppNavigationMenu'
import { StatusBar } from '@/components/status-bar/StatusBar'
import { selectAppRailVisible } from '@/components/app-rail/app-rail-layout'
import { useAppStore } from '@/store'
import { useDockMagnification } from '@/hooks/use-dock-magnification'

const SidebarToolbar = React.memo(function SidebarToolbar(): React.JSX.Element {
  const appRailVisible = useAppStore(selectAppRailVisible)
  const floatingTerminalOpen = useAppStore((s) => s.floatingWorkspacePanelOpen)
  const dockRef = useDockMagnification<HTMLDivElement>({
    itemSelector: 'button',
    amplitude: 0.44,
    influenceRadius: 78,
    clusterGapPx: 1000,
    wholeItemInfluence: true,
    fitViewport: 'cluster',
    edgeInsetPx: 4,
    liftPx: 3,
    anchor: 'auto'
  })
  return (
    <div
      ref={dockRef}
      data-sidebar-footer-toolbar=""
      data-dock-magnify-buttons=""
      className="flex items-center justify-between gap-1 px-2.5 py-2"
    >
      <div className="flex items-center gap-0.5">
        {appRailVisible ? <SidebarAppNavigationMenu /> : null}
        <StatusBar floatingTerminalOpen={floatingTerminalOpen} mode="compact" />
      </div>
      <SidebarSettingsHelpMenu />
    </div>
  )
})

export default SidebarToolbar
