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
    itemSelector: '[data-dock-button-face]',
    amplitude: 0.42,
    influenceRadius: 88,
    clusterGapPx: 64,
    fitViewport: 'cluster',
    edgeInsetPx: 4,
    liftPx: 3,
    pushFactor: 1,
    anchor: 'auto'
  })
  return (
    <div
      ref={dockRef}
      data-sidebar-footer-toolbar=""
      data-dock-magnify-buttons=""
      className="flex items-center justify-between px-4 py-2"
    >
      {appRailVisible ? <SidebarAppNavigationMenu /> : null}
      <StatusBar floatingTerminalOpen={floatingTerminalOpen} mode="compact" />
      <SidebarSettingsHelpMenu />
    </div>
  )
})

export default SidebarToolbar
