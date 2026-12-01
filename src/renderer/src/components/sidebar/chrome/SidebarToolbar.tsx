import React from 'react'
import { SidebarSettingsHelpMenu } from './SidebarSettingsHelpMenu'
import { SidebarAppNavigationMenu } from './SidebarAppNavigationMenu'
import { SidebarStatusSummaryMenu } from './SidebarStatusSummaryMenu'
import { selectAppRailVisible } from '@/components/app-rail/app-rail-layout'
import { useAppStore } from '@/store'

const SidebarToolbar = React.memo(function SidebarToolbar(): React.JSX.Element {
  const appRailVisible = useAppStore(selectAppRailVisible)
  return (
    <div
      data-sidebar-footer-toolbar=""
      className="flex items-center justify-between gap-1 px-2.5 py-2"
    >
      <div className="flex items-center gap-0.5">
        {appRailVisible ? <SidebarAppNavigationMenu /> : null}
        <SidebarStatusSummaryMenu />
      </div>
      <SidebarSettingsHelpMenu />
    </div>
  )
})

export default SidebarToolbar
