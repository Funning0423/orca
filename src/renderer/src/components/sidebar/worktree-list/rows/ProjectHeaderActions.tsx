import React from 'react'
import { cn } from '@/lib/class-names'
import { ChevronDown } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { handleRepoHeaderCollapseAffordancePointerDown } from './header-event-guards'

// Hover actions overlay titles; touch keeps them in flow. Pointer/self-stretch prevent action gutters becoming drag handles.
export const PROJECT_HEADER_ACTIONS_CLASS_NAME = cn(
  'flex shrink-0 cursor-pointer items-center gap-0.5 self-stretch',
  'can-hover:absolute can-hover:right-1 can-hover:top-1/2 can-hover:z-10 can-hover:-translate-y-1/2',
  'can-hover:rounded-md can-hover:bg-worktree-sidebar can-hover:pl-1',
  'can-hover:pointer-events-none can-hover:opacity-0 can-hover:transition-opacity',
  'group-hover:pointer-events-auto group-hover:opacity-100',
  'has-[:focus-visible]:pointer-events-auto has-[:focus-visible]:opacity-100',
  'has-[button[aria-expanded=true]:not([data-repo-header-collapse-affordance])]:pointer-events-auto',
  'has-[button[aria-expanded=true]:not([data-repo-header-collapse-affordance])]:opacity-100'
)

export function ProjectHeaderActions({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>): React.JSX.Element {
  return (
    <div
      data-repo-header-actions=""
      className={cn(PROJECT_HEADER_ACTIONS_CLASS_NAME, className)}
      {...props}
    />
  )
}

export function ProjectHeaderCollapseButton({
  label,
  collapsed,
  onToggle
}: {
  label: string
  collapsed: boolean
  onToggle: (event: React.MouseEvent) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <button
      type="button"
      className="flex size-5 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      data-repo-header-collapse-affordance=""
      aria-label={
        collapsed
          ? t('sidebar.projectsSection.expand', 'Expand {{title}}', { title: label })
          : t('sidebar.projectsSection.collapse', 'Collapse {{title}}', { title: label })
      }
      aria-expanded={!collapsed}
      onPointerDown={handleRepoHeaderCollapseAffordancePointerDown}
      onClick={(event) => {
        event.stopPropagation()
        onToggle(event)
      }}
    >
      <ChevronDown className={cn('size-3.5 transition-transform', collapsed && '-rotate-90')} />
    </button>
  )
}
