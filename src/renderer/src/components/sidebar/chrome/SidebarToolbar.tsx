import React from 'react'
import { SidebarSettingsHelpMenu } from './SidebarSettingsHelpMenu'
import { selectAppRailVisible } from '@/components/app-rail/app-rail-layout'
import { useAppStore } from '@/store'

const SidebarToolbar = React.memo(function SidebarToolbar(): React.JSX.Element | null {
  const appRailVisible = useAppStore(selectAppRailVisible)
  return appRailVisible ? null : (
    <div className="flex items-center gap-1 border-t border-worktree-sidebar-border px-2 py-1.5">
      <SidebarSettingsHelpMenu />
    </div>
  )
})

export default SidebarToolbar
