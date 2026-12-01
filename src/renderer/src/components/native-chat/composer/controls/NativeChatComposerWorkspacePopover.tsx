import { useMemo, useState } from 'react'
import { Folder, GitBranch } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { getWorktreeGitIdentityDisplay } from '../../../../../../shared/worktree/row-display/git-identity-display'
import {
  createNativeChatComposerWorkspaceSelector,
  type NativeChatComposerWorkspaceTarget
} from './native-chat-composer-workspace'
import { NativeChatComposerWorkspace } from './NativeChatComposerWorkspace'
import { NativeChatAntigravityAuthChip } from '../../antigravity-auth/NativeChatAntigravityAuthChip'

/** Empty-hidden slot so urgent Antigravity auth notices still surface while the workspace strip is folded. */
export function NativeChatComposerAuthFooter(): React.JSX.Element {
  return (
    <div className="mt-1.5 flex justify-end px-2 empty:hidden">
      <NativeChatAntigravityAuthChip textClassName="text-2xs" />
    </div>
  )
}

/** Compact toolbar trigger holding the relocated machine, checkout, branch, Slack mirror, and auth controls. */
export function NativeChatComposerWorkspacePopover({
  terminalTabId,
  structuredTransport,
  pendingCreationId,
  isWorking = false
}: {
  terminalTabId: string
  pendingCreationId?: string
  structuredTransport?: NativeChatComposerWorkspaceTarget
  isWorking?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const { worktreeId, runtimeEnvironmentId } = structuredTransport ?? {}
  const creationId = pendingCreationId ?? structuredTransport?.pendingCreationId
  const hasTransport = structuredTransport !== undefined
  const selector = useMemo(
    () =>
      createNativeChatComposerWorkspaceSelector(
        terminalTabId,
        hasTransport
          ? { worktreeId, runtimeEnvironmentId: runtimeEnvironmentId ?? null }
          : undefined,
        creationId
      ),
    [terminalTabId, worktreeId, runtimeEnvironmentId, hasTransport, creationId]
  )
  const { hostId, checkout, branch, head } = useAppStore(useShallow(selector))
  const identity = getWorktreeGitIdentityDisplay({ branch, head })

  if (!hostId && !checkout && !identity) {
    return null
  }

  const branchLabel = identity?.kind === 'branch' ? identity.branchName : identity?.shortHead
  const compactLabel = branchLabel ?? checkout ?? ''
  const triggerTitle = t(
    'components.native-chat.composerWorkspace.contextLabel',
    'Workspace context'
  )
  const ariaLabel = compactLabel ? `${triggerTitle}: ${compactLabel}` : triggerTitle

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip open={open ? false : undefined}>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost-muted"
              size="toolbar"
              data-composer-workspace-trigger=""
              aria-label={ariaLabel}
              className="max-w-44"
            >
              {identity ? (
                <GitBranch className="size-4 shrink-0" strokeWidth={1.8} aria-hidden />
              ) : (
                <Folder className="size-4 shrink-0" strokeWidth={1.8} aria-hidden />
              )}
              {compactLabel ? (
                <span
                  data-composer-label=""
                  className={
                    identity
                      ? 'min-w-0 truncate font-mono text-xs'
                      : 'min-w-0 truncate text-xs font-normal'
                  }
                >
                  {compactLabel}
                </span>
              ) : null}
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          {ariaLabel}
        </TooltipContent>
      </Tooltip>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={8}
        className="w-72"
        aria-label={triggerTitle}
      >
        <div className="p-3">
          <NativeChatComposerWorkspace
            terminalTabId={terminalTabId}
            structuredTransport={structuredTransport}
            pendingCreationId={pendingCreationId}
            isWorking={isWorking}
            layout="panel"
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}
