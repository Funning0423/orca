import React from 'react'
import {
  Bell,
  Blocks,
  BookOpen,
  CalendarClock,
  Files,
  Grid2X2,
  List,
  Smartphone
} from 'lucide-react'
import { useAppStore } from '@/store/index'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useActivityInboxAttention } from '@/components/activity/inbox/use-activity-inbox-dot'
import { selectActivityInboxEnabled } from '@/lib/activity-center-enabled'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import {
  APP_RAIL_DESTINATION_IDS,
  activateRailDestination,
  type AppRailDestinationId
} from '@/components/app-rail/app-rail-destinations'
import { activateListRailItem, navigateFromRail } from '@/components/app-rail/app-rail-navigation'

/** Holds the folded app-rail destinations inside the quiet left sidebar footer. */
export function SidebarAppNavigationMenu(): React.JSX.Element {
  const t = useTranslate()
  const activityInbox = useAppStore(selectActivityInboxEnabled)
  const { agents: hasAgentActivity, bots: hasBotActivity } = useActivityInboxAttention()
  const hasActivity = hasAgentActivity || hasBotActivity
  const activeView = useAppStore((s) => s.activeView)
  const sidebarBody = useAppStore((s) => s.sidebarBody ?? 'workspaces')
  const setSidebarBody = useAppStore((s) => s.setSidebarBody)
  const webClient = isWebClientLocation()
  const label = t('appRail.navigationLabel', 'App navigation')

  const destinationLabel = (id: AppRailDestinationId): string => {
    switch (id) {
      case 'tasks':
        return t('auto.components.sidebar.SidebarNav.fee535205b', 'Tasks')
      case 'automations':
        return t('auto.components.sidebar.SidebarNav.f323383e9a', 'Automations')
      case 'artifacts':
        return t('auto.components.sidebar.SidebarNav.artifacts', 'Artifacts')
      case 'skills':
        return t('auto.components.sidebar.SidebarNav.skills', 'Skills')
      case 'plugins':
        return t('auto.components.settings.PluginsSettingsSection.title', 'Plugins')
      case 'mobile':
        return t('auto.components.sidebar.SidebarNav.1b5c41caee', 'Orca Mobile')
    }
  }

  const destinationIcon = (id: AppRailDestinationId): React.ReactNode => {
    switch (id) {
      case 'tasks':
        return <List className="size-3.5" aria-hidden />
      case 'automations':
        return <CalendarClock className="size-3.5" aria-hidden />
      case 'artifacts':
        return <Files className="size-3.5" aria-hidden />
      case 'skills':
        return <BookOpen className="size-3.5" aria-hidden />
      case 'plugins':
        return <Blocks className="size-3.5" aria-hidden />
      case 'mobile':
        return <Smartphone className="size-3.5" aria-hidden />
    }
  }

  const destinations = APP_RAIL_DESTINATION_IDS.filter((id) => id !== 'plugins' || !webClient)
  const openActivity = (): void => {
    if (activityInbox) {
      navigateFromRail(() => activateListRailItem(useAppStore, 'activity'))
    } else {
      setSidebarBody?.(sidebarBody === 'agents' ? 'workspaces' : 'agents')
    }
  }

  return (
    <DropdownMenu modal={false}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-sm"
              data-sidebar-app-nav-trigger=""
              aria-label={label}
              className="relative"
            >
              <span data-dock-button-face="">
                <Grid2X2 className="size-[18px]" strokeWidth={1.8} aria-hidden />
                {hasActivity ? (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute top-1 right-1 size-1.5 rounded-full bg-unread ring-1 ring-worktree-sidebar"
                  />
                ) : null}
              </span>
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={18}>
          {label}
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent side="top" align="start" sideOffset={18} className="w-52">
        <DropdownMenuItem onSelect={openActivity}>
          <Bell className="size-3.5" aria-hidden />
          <span className="flex-1">{t('appRail.activity', 'Activity')}</span>
          {hasActivity ? <span aria-hidden className="size-1.5 rounded-full bg-unread" /> : null}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {destinations.map((id) => (
          <DropdownMenuItem
            key={id}
            data-active={activeView === id ? 'true' : undefined}
            onSelect={() => activateRailDestination(id)}
          >
            {destinationIcon(id)}
            <span className="flex-1">{destinationLabel(id)}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
