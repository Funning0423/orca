import React from 'react'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import { useCombinedRefs } from '@dnd-kit/utilities'
import { cn } from '@/lib/class-names'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { animateSidebarSectionFold } from './sidebar-section-fold'

export type SidebarSectionFold = {
  collapsed: boolean
  /** Spoken action, e.g. "Collapse Projects". */
  label: string
  /** Hover text when the spoken label carries more than the action; defaults to `label`. */
  tooltip?: string
  onToggle: () => void
  /** Nothing to fold yet: the button stays inert and the arrow is hidden. */
  disabled?: boolean
}

type SidebarSectionHeaderProps = {
  title: string
  /** Names the section for tests and tours, e.g. `projects`. */
  sectionId: string
  /** The section's controls on the right; null leaves the row to the title and its summary. */
  actions: React.ReactNode
  /** Makes the title area a fold button; Bots and Projects share it. */
  fold?: SidebarSectionFold
  /** Shown after the title, e.g. a count or folded preview. */
  summary?: React.ReactNode
  /** A control right after the title; positioned so it stays clickable over the fold button. */
  titleAccessory?: React.ReactNode
  tourTarget?: string
  reorderable?: boolean
}

/** A top-level sidebar section's header row: its title on the left, its controls on the right. */
export function SidebarSectionHeader({
  title,
  sectionId,
  actions,
  fold,
  summary,
  titleAccessory,
  tourTarget,
  reorderable = false
}: SidebarSectionHeaderProps): React.JSX.Element {
  const { setNodeRef, setActivatorNodeRef, listeners, isDragging } = useDraggable({
    id: sectionId,
    disabled: !reorderable
  })
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: sectionId,
    disabled: !reorderable
  })
  const headerRef = useCombinedRefs(setNodeRef, setDropRef)
  return (
    <div
      ref={headerRef}
      data-sidebar-reveal-header=""
      data-sidebar-section-header={fold ? sectionId : undefined}
      className={cn(
        'group/sidebar-header relative mx-1 mt-1.5 flex h-8 min-w-0 shrink-0 items-center justify-between gap-1.5 rounded-lg px-2 transition-colors duration-150',
        isDragging && 'pointer-events-none opacity-0',
        isOver && !isDragging && 'outline-1 outline-offset-1 outline-worktree-sidebar-ring'
      )}
    >
      {fold ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              ref={setActivatorNodeRef}
              {...listeners}
              type="button"
              className="peer absolute inset-0 rounded-lg transition-colors duration-150 enabled:cursor-pointer enabled:hover:bg-[color-mix(in_srgb,var(--glass-ink,var(--foreground))_6%,transparent)] focus-visible:outline-none focus-visible:shadow-(--orca-focus-ring-inset)"
              aria-label={fold.label}
              aria-expanded={!fold.collapsed}
              disabled={fold.disabled}
              data-sidebar-section-fold={sectionId}
              onClick={(event) => {
                animateSidebarSectionFold(event.currentTarget, fold.onToggle)
                // A clicked header must not keep focus once the pointer leaves.
                if (event.detail > 0) {
                  event.currentTarget.blur()
                }
              }}
            />
          </TooltipTrigger>
          <TooltipContent side="bottom" align="start" sideOffset={6}>
            {fold.tooltip ?? fold.label}
          </TooltipContent>
        </Tooltip>
      ) : null}
      <div
        className={cn(
          'pointer-events-none relative z-10 flex min-w-0 flex-1 items-center gap-1.5',
          fold && 'group/section-header h-full'
        )}
        data-sidebar-section={fold ? sectionId : undefined}
        data-contextual-tour-target={tourTarget}
      >
        <span
          // Truncate localized titles because fixed-width actions cannot shrink inside the short header row.
          className="min-w-0 truncate select-none pl-1 pr-0.5 text-[12px] font-semibold text-muted-foreground/85"
          data-sidebar-section-title={sectionId}
        >
          {title}
        </span>
        {titleAccessory ? (
          <div className="pointer-events-auto relative z-10 flex shrink-0 items-center">
            {titleAccessory}
          </div>
        ) : null}
        {summary ? (
          <div className="pointer-events-auto relative z-10 min-w-0 flex-1">{summary}</div>
        ) : null}
      </div>
      {actions == null ? null : (
        <div
          className="relative z-10 flex shrink-0 items-center gap-0.5"
          onClick={(event) => event.stopPropagation()}
        >
          {actions}
        </div>
      )}
    </div>
  )
}
