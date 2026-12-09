import React, { useState } from 'react'
import { Gauge, PanelBottom, PanelsTopLeft } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { useStatusBarController } from '@/components/status-bar/composition/use-status-bar-controller'
import { UsageRosterPanel } from '@/components/status-bar/usage/UsageRosterPanel'
import { ClaudeSwitcherMenu } from '@/components/status-bar/accounts/ClaudeSwitcherMenu'
import { CodexSwitcherMenu } from '@/components/status-bar/accounts/CodexSwitcherMenu'
import { ProviderDetailsMenu } from '@/components/status-bar/usage/ProviderDetailsMenu'
import { isUsageUrgent } from '@/components/status-bar/usage/StatusBarProviderSegment'
import { isOwnerNotSetUpPlaceholder } from '@/components/status-bar/usage/owner-usage-rate-limits'
import { StatusBarAttentionPill } from '@/components/status-bar/attention/StatusBarAttentionPill'
import { CaffeinateStatusSegment } from '@/components/status-bar/CaffeinateStatusSegment'
import { TOGGLE_FLOATING_TERMINAL_EVENT } from '@/components/floating-terminal/workspace/floating-workspace-open-intent'
import { isPairedWebClientWindow } from '@/app-shell/chrome/desktop-window-chrome'
import { setStatusBarDocked } from '@/components/status-bar/status-bar-dock-mode'

export type SidebarStatusSummaryController = NonNullable<ReturnType<typeof useStatusBarController>>

/** Compact sidebar-footer anchor holding live usage quotas, accounts, and status controls while the bottom bar is folded. */
export function SidebarStatusSummaryMenu({
  controller
}: {
  controller: SidebarStatusSummaryController
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)

  const {
    anyFetching,
    canSignInFromUsageRow,
    floatingTerminalActionLabel,
    handleManageAccounts,
    handleOpenProviderAccounts,
    handleRefresh,
    handleUsageDetails,
    isRefreshing,
    ownerUsage,
    remoteOwner,
    rosterProviders,
    setStatusBarUsageMode,
    showFloatingTerminalToggle,
    showFloatingWorkspaceAttentionDot,
    statusBarUsageMode,
    usagePercentageDisplay
  } = controller

  const hasUrgentQuota = rosterProviders.some(isUsageUrgent)
  const showDot = hasUrgentQuota || showFloatingWorkspaceAttentionDot
  const label = t('auto.components.status.bar.UsageRosterPanel.title', 'Usage')

  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-sm"
              data-sidebar-status-trigger=""
              aria-label={label}
              className="relative"
            >
              <span data-dock-button-face="">
                <Gauge className="size-[18px]" strokeWidth={1.8} aria-hidden />
                {showDot ? (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute top-1 right-1 size-1.5 rounded-full bg-annotation-highlight ring-1 ring-worktree-sidebar"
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
      <DropdownMenuContent
        side="top"
        align="start"
        sideOffset={18}
        variant="picker"
        className="w-[420px] max-w-[calc(100vw-1rem)]"
        onPointerDownOutside={(event) => {
          if (
            event.target instanceof Element &&
            event.target.closest('[data-nested-status-overlay]')
          ) {
            event.preventDefault()
          }
        }}
        onInteractOutside={(event) => {
          if (
            event.target instanceof Element &&
            event.target.closest('[data-nested-status-overlay]')
          ) {
            event.preventDefault()
          }
        }}
      >
        {rosterProviders.length > 0 ? (
          <UsageRosterPanel
            actionsAvailable={
              remoteOwner === null ||
              remoteOwner.environmentId !== null ||
              remoteOwner.wslDistro !== undefined
            }
            providers={rosterProviders}
            display={usagePercentageDisplay}
            statusBarUsageMode={statusBarUsageMode}
            onStatusBarUsageModeChange={setStatusBarUsageMode}
            isRefreshing={isRefreshing || anyFetching}
            onRefresh={handleRefresh}
            onOpenProvider={handleOpenProviderAccounts}
            onSignIn={handleOpenProviderAccounts}
            canSignIn={canSignInFromUsageRow}
            onManageAccounts={handleManageAccounts}
            onUsageDetails={handleUsageDetails}
            renderRow={(p, rowNode) => {
              if (isOwnerNotSetUpPlaceholder(p)) {
                return null
              }
              if (p.provider === 'claude') {
                return (
                  <ClaudeSwitcherMenu
                    claude={p}
                    ownerUsage={ownerUsage}
                    asSubmenu
                    triggerContent={rowNode}
                  />
                )
              }
              if (p.provider === 'codex') {
                return (
                  <CodexSwitcherMenu
                    codex={p}
                    ownerUsage={ownerUsage}
                    asSubmenu
                    triggerContent={rowNode}
                  />
                )
              }
              return (
                <ProviderDetailsMenu
                  provider={p}
                  asSubmenu
                  triggerContent={rowNode}
                  ariaLabel={t(
                    'auto.components.status.bar.UsageRosterPanel.openDetails',
                    'Open usage details'
                  )}
                />
              )
            }}
          />
        ) : (
          <div className="px-3 py-2.5 text-xs text-muted-foreground">
            {t('auto.components.status.bar.UsageRosterPanel.title', 'Usage')}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 border-t border-border/70 px-3 py-2 text-xs">
          {!isPairedWebClientWindow() ? <CaffeinateStatusSegment nestedInMenu /> : null}
          {showFloatingTerminalToggle ? (
            <Button
              type="button"
              variant="ghost-muted"
              size="xs"
              onClick={() => {
                setOpen(false)
                window.dispatchEvent(new CustomEvent(TOGGLE_FLOATING_TERMINAL_EVENT))
              }}
            >
              <PanelsTopLeft className="size-3.5" aria-hidden />
              <span>{floatingTerminalActionLabel}</span>
            </Button>
          ) : null}
          <StatusBarAttentionPill nestedInMenu />
          <Button
            type="button"
            variant="ghost-muted"
            size="xs"
            className="ml-auto"
            onClick={() => {
              setStatusBarDocked(true)
              setOpen(false)
            }}
          >
            <PanelBottom className="size-3.5" aria-hidden />
            <span>{t('statusBar.dockBottomBar', 'Dock bottom bar')}</span>
          </Button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
