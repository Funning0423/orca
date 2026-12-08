import React, { Suspense, useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '@/store/index'
import { useTranslate } from '@/i18n/use-translate'
import { SidebarHeaderActions } from './sidebar-header-actions'
import { SidebarSectionHeader } from '../SidebarSectionHeader'
import { PROJECTS_SECTION_GROUP_KEY } from '../../../../../shared/sidebar-list/sections/group-keys'
import { Popover, PopoverAnchor } from '@/components/ui/popover'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { useLatchedOpen } from '@/app-shell/root-surfaces/use-latched-open'

const LazyAgentsSidebarIntroPopoverContent = lazyWithRetry(
  () =>
    import('./AgentsSidebarIntroPopoverContent').then((module) => ({
      default: module.AgentsSidebarIntroPopoverContent
    })),
  { reloadKey: 'agents-sidebar-intro-popover-content' }
)

type SidebarHeaderProps = {
  /** Rail on: Activity opens from the rail, so the header has no bell and is titled Activity while it shows. */
  activityInbox?: boolean
  activityBadgeTarget?: React.Ref<HTMLSpanElement>
  /** Receives the activity summary ("Needs You: 3") while the bell's tooltip is open. */
  activityTooltipTarget?: React.Ref<HTMLSpanElement>
  onWorkspaceBoardMenuOpenChange: (open: boolean) => void
  activityOptionsTarget?: React.Ref<HTMLDivElement>
  /** Only with Bots present, so the sidebar never folds down to nothing. */
  collapsible?: boolean
  projectsCollapseTarget?: React.Ref<HTMLDivElement>
}

const SidebarHeader = React.memo(function SidebarHeader({
  activityInbox = false,
  onWorkspaceBoardMenuOpenChange,
  activityOptionsTarget,
  collapsible = false
}: SidebarHeaderProps) {
  const t = useTranslate()
  // Subscribe this memoized header to locale changes before using translate().
  useTranslation()
  const sidebarBody = useAppStore((s) => s.sidebarBody ?? 'workspaces')
  const groupBy = useAppStore((s) => s.groupBy)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const agentsViewActive = sidebarBody === 'agents'
  const agentsSidebarIntroShown = useAppStore((s) => s.settings?.agentsSidebarIntroShown === true)
  const migratedFromExperimental = useAppStore(
    (s) => s.settings?.agentsSidebarMigratedFromExperimental === true
  )
  const introTitleId = useId()
  const introDescriptionId = useId()
  // Existing users who opted into the former Experimental Agents view get one explanation.
  const introOpen = migratedFromExperimental && !agentsSidebarIntroShown && !activityInbox
  const hasOpenedIntro = useLatchedOpen(introOpen)
  const acknowledgeIntro = React.useCallback(() => {
    void updateSettings?.({ agentsSidebarIntroShown: true })
  }, [updateSettings])
  const projectsCollapsed = useAppStore(
    (s) => collapsible && s.collapsedGroups.has(PROJECTS_SECTION_GROUP_KEY)
  )
  const toggleCollapsedGroup = useAppStore((s) => s.toggleCollapsedGroup)
  const inboxShowing = activityInbox && agentsViewActive
  const sidebarTitle = inboxShowing
    ? t('appRail.activity', 'Activity')
    : groupBy === 'repo'
      ? t('dashboard.sidebar.projects', 'Projects')
      : t('dashboard.sidebar.workspaces', 'Workspaces')

  const fold = collapsible
    ? {
        collapsed: projectsCollapsed,
        label: projectsCollapsed
          ? t('sidebar.projectsSection.expand', 'Expand {{title}}', { title: sidebarTitle })
          : t('sidebar.projectsSection.collapse', 'Collapse {{title}}', {
              title: sidebarTitle
            }),
        onToggle: () => toggleCollapsedGroup(PROJECTS_SECTION_GROUP_KEY)
      }
    : undefined

  return (
    <SidebarSectionHeader
      title={sidebarTitle}
      sectionId={inboxShowing ? 'activity' : groupBy === 'repo' ? 'projects' : 'workspaces'}
      reorderable={collapsible}
      fold={fold}
      tourTarget={groupBy === 'repo' && !inboxShowing ? 'projects-collapse-all' : undefined}
      actions={
        <>
          {introOpen ? (
            <Popover
              open={introOpen}
              onOpenChange={(open) => {
                if (!open) {
                  acknowledgeIntro()
                }
              }}
            >
              <PopoverAnchor asChild>
                <span className="sr-only" aria-hidden="true" />
              </PopoverAnchor>
              {hasOpenedIntro ? (
                <Suspense fallback={null}>
                  <LazyAgentsSidebarIntroPopoverContent
                    introTitleId={introTitleId}
                    introDescriptionId={introDescriptionId}
                    onAcknowledge={acknowledgeIntro}
                  />
                </Suspense>
              ) : null}
            </Popover>
          ) : null}
          <SidebarHeaderActions
            onWorkspaceBoardMenuOpenChange={onWorkspaceBoardMenuOpenChange}
            agentsViewActive={agentsViewActive}
            inboxShowing={inboxShowing}
            activityOptionsTarget={activityOptionsTarget}
            minimal
          />
        </>
      }
    />
  )
})

export default SidebarHeader
