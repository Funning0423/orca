import React from 'react'
import { SidebarSettingsHelpMenu } from './SidebarSettingsHelpMenu'
import { SidebarAppNavigationMenu } from './SidebarAppNavigationMenu'
import { StatusBar } from '@/components/status-bar/StatusBar'
import { selectAppRailVisible } from '@/components/app-rail/app-rail-layout'
import { useAppStore } from '@/store'

const SidebarToolbar = React.memo(function SidebarToolbar(): React.JSX.Element {
  const appRailVisible = useAppStore(selectAppRailVisible)
  const floatingTerminalOpen = useAppStore((s) => s.floatingWorkspacePanelOpen)
  return (
    <div
      data-sidebar-footer-toolbar=""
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
