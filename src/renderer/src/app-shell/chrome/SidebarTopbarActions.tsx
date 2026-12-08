import { Button } from '@/components/ui/button'
import { SidebarToggleIcon } from '@/components/icons/SidebarToggleIcon'
import { SidebarSearchButton } from '@/components/sidebar/chrome/SidebarSearchButton'
import { WORKSPACE_LIST_REGION_ID } from '@/components/app-rail/app-rail-layout'
import { useAppStore } from '@/store/index'
import { getTitlebarSidebarToggle, handOffSidebarToggleFocus } from './titlebar-sidebar-toggle-ref'

export function SidebarTopbarActions({
  searchAllowed,
  collapseLabel
}: {
  searchAllowed: boolean
  collapseLabel: string
}): React.JSX.Element {
  return (
    <div
      data-titlebar-sidebar-actions=""
      className="flex min-w-0 flex-1 items-center justify-end gap-[var(--orca-pill-control-gap)] pr-[var(--orca-shell-half-gap)]"
    >
      {searchAllowed ? <SidebarSearchButton /> : null}
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="shrink-0"
        title={collapseLabel}
        aria-label={collapseLabel}
        aria-controls={WORKSPACE_LIST_REGION_ID}
        aria-expanded={true}
        data-sidebar-collapse=""
        onClick={(event) => {
          const column = event.currentTarget.closest('[data-app-left-column]')
          handOffSidebarToggleFocus(
            event.currentTarget,
            () =>
              column?.querySelector<HTMLElement>('[data-app-rail-item="workspaces"]') ??
              getTitlebarSidebarToggle()
          )
          useAppStore.getState().setSidebarOpen(false)
        }}
      >
        <SidebarToggleIcon side="left" size={16} />
      </Button>
    </div>
  )
}
