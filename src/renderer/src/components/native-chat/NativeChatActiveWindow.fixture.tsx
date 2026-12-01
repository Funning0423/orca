import { useMemo, useState } from 'react'
import { DndContext } from '@dnd-kit/core'
import type { Tab } from '../../../../shared/workspace-layout/tab-groups/tab-types'
import {
  buildActiveWindowMessages,
  FIXTURE_PROJECT_WORKTREE,
  FIXTURE_REPO,
  FIXTURE_WORKER_WORKTREE,
  type ActiveWindowMode
} from './native-chat-active-window-data'
import { createActiveWindowFixture } from './native-chat-active-window-fixture-factory'
import { AppShellLeftColumn } from '@/app-shell/chrome/AppShellLeftColumn'
import { TitlebarLeftControls } from '@/app-shell/chrome/TitlebarLeftControls'
import { useAppChromeLayout } from '@/app-shell/chrome/use-app-chrome-layout'
import { AppRail } from '../app-rail/AppRail'
import { ConfirmationDialogProvider } from '../dismiss/confirmation/confirmation-dialog'
import { SidebarBotsSection } from '../bots/SidebarBotsSection'
import { SidebarBotsSplit, SidebarProjectsListSlot } from '../sidebar/SidebarBotsSplit'
import { SidebarContentViewport } from '../sidebar/SidebarContentViewport'
import SidebarHeader from '../sidebar/chrome/SidebarHeader'
import SidebarNav from '../sidebar/chrome/SidebarNav'
import SidebarToolbar from '../sidebar/chrome/SidebarToolbar'
import WorktreeCard from '../sidebar/workspace-card/surface/WorktreeCard'
import { RepoMark } from '../repo/RepoMark'
import TabBar from '../tab-bar/TabBar'
import { NativeChatMessageList } from './NativeChatMessageList'
import { NativeChatPaneHeader } from './pane/actions/NativeChatPaneHeader'
import { NativeChatHeaderSlotContext } from './pane/actions/native-chat-header-slot-context'
import { NativeChatDock, NativeChatDockTranscript } from './pane/dock/NativeChatDock'
import { NativeChatComposerField } from './composer/editor/NativeChatComposerField'
import { NativeChatComposerWorkspacePopover } from './composer/controls/NativeChatComposerWorkspacePopover'
import { NativeChatApprovalCard } from './prompts/NativeChatApprovalCard'
import { nativeChatAppearanceStyle } from './appearance/native-chat-appearance-style'
import type { NativeChatLiveSession } from './session/terminal/read/native-chat-live-session-contract'

const noop = (): void => {}
const IME = {
  isComposing: () => false,
  ownsKeyDown: () => false,
  reset: noop,
  setComposing: noop
}

const WINDOW_FRAME_STYLE: React.CSSProperties & Record<'--app-header-height', string> = {
  '--app-header-height': '36px'
}

export function ActiveWindowScene({
  mode,
  tab,
  fontSize,
  codeFontSize,
  draft = ''
}: {
  mode: ActiveWindowMode
  tab: Tab & { contentType: 'agent-session' }
  fontSize?: number
  codeFontSize?: number
  draft?: string
}): React.JSX.Element {
  const layout = useAppChromeLayout()
  const [headerSlot, setHeaderSlot] = useState<HTMLDivElement | null>(null)
  const headerSlotValue = useMemo(
    () => ({ slot: headerSlot, setSlot: setHeaderSlot }),
    [headerSlot]
  )
  const session: NativeChatLiveSession = useMemo(
    () => ({
      agent: 'claude',
      sessionId: tab.entityId,
      status: 'ready',
      readPhase: 'ready',
      messages: buildActiveWindowMessages(mode),
      hasMore: false,
      loadingEarlier: false,
      olderHistoryGeneration: 0,
      loadEarlier: async () => 'applied'
    }),
    [mode, tab.entityId]
  )
  const sidebarList = (
    <div
      data-sidebar-content-shell=""
      className="relative flex min-h-0 flex-col overflow-hidden bg-worktree-sidebar text-worktree-sidebar-foreground"
      style={{ width: 280 }}
    >
      <SidebarContentViewport>
        <SidebarNav />
        <SidebarBotsSplit>
          <SidebarBotsSection onOpenBot={noop} reorderable />
        </SidebarBotsSplit>
        <SidebarHeader onWorkspaceBoardMenuOpenChange={noop} collapsible />
        <SidebarProjectsListSlot botsShown>
          <div className="flex flex-col gap-0.5 px-2 pb-2">
            <div className="flex items-center gap-1.5 px-1.5 py-1 text-xs font-medium text-muted-foreground">
              <RepoMark repo={FIXTURE_REPO} />
              <span className="truncate">{FIXTURE_REPO.displayName}</span>
            </div>
            <WorktreeCard
              worktree={FIXTURE_PROJECT_WORKTREE}
              repo={FIXTURE_REPO}
              isActive={mode === 'project'}
              isActiveSurface={mode === 'project'}
            />
            <WorktreeCard
              worktree={FIXTURE_WORKER_WORKTREE}
              repo={FIXTURE_REPO}
              isActive={mode === 'worker'}
              isActiveSurface={mode === 'worker'}
            />
          </div>
        </SidebarProjectsListSlot>
      </SidebarContentViewport>
      <div className="relative mt-auto shrink-0">
        <SidebarToolbar />
      </div>
    </div>
  )

  return (
    <ConfirmationDialogProvider>
      <DndContext>
        <div
          data-fixture-window-frame=""
          className="flex h-[840px] w-full flex-row overflow-hidden rounded-2xl text-foreground shadow-[0_24px_60px_-18px_rgb(0_0_0/0.28)]"
          style={WINDOW_FRAME_STYLE}
        >
          <AppShellLeftColumn
            layout={layout}
            titlebarLeftControls={<TitlebarLeftControls layout={layout} />}
            rail={<AppRail listVisible={layout.sidebarOpen} style={layout.leftSidebarStyle} />}
            list={sidebarList}
          />
          <div className="group/tab-group relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <div
              className="h-(--workspace-tab-row-height) shrink-0 bg-tab-bar"
              data-tab-group-strip-id={tab.groupId}
            >
              <div className="@container/tab-strip flex h-full items-stretch px-2">
                <TabBar
                  tabs={[]}
                  agentSessionTabs={[tab]}
                  activeTabId={tab.id}
                  activeTabType="agent-session"
                  worktreeId={tab.worktreeId}
                  groupId={tab.groupId}
                  expandedPaneByTabId={{}}
                  showAgentLaunchItems={false}
                  onActivate={noop}
                  onActivateAgentSession={noop}
                  onClose={noop}
                  onCloseOthers={noop}
                  onCloseToRight={noop}
                  onCloseToLeft={noop}
                  onNewTerminalTab={noop}
                  onNewBrowserTab={noop}
                  onSetCustomTitle={noop}
                  onSetTabColor={noop}
                  onTogglePaneExpand={noop}
                />
              </div>
            </div>
            <div
              data-native-chat-root="true"
              className="native-chat-appearance relative flex min-h-0 flex-1 flex-col bg-chat-canvas"
              style={nativeChatAppearanceStyle(
                fontSize !== undefined || codeFontSize !== undefined
                  ? { nativeChatAppearance: { fontSize, codeFontSize } }
                  : {}
              )}
            >
              <NativeChatHeaderSlotContext value={headerSlotValue}>
                <NativeChatPaneHeader
                  tabId={tab.id}
                  worktreeId={tab.worktreeId}
                  groupId={tab.groupId}
                  nativeChat={{ sessionId: tab.entityId, agent: 'claude' }}
                  focused
                  colorScheme={undefined}
                />
                <NativeChatDockTranscript>
                  <NativeChatMessageList session={session} isWorking={false} expandSignal={false} />
                </NativeChatDockTranscript>
                <NativeChatDock>
                  {mode === 'worker' ? (
                    <div className="mx-auto w-full max-w-(--chat-content-max-width) px-4 pb-2">
                      <NativeChatApprovalCard
                        approval={{
                          title: 'Apply layout changes to renderer?',
                          description: 'Write access: /fictional/orca-ui/src/renderer',
                          decisionReason: 'Modifies active workspace shell styling.',
                          detail: 'update src/renderer/src/assets/main.css\n+24 -11',
                          options: [
                            { label: 'Allow', send: 'accept' },
                            { label: 'Allow for session', send: 'acceptForSession' },
                            { label: 'Deny', send: 'decline' }
                          ]
                        }}
                        onChoose={noop}
                      />
                    </div>
                  ) : null}
                  <NativeChatComposerField
                    draftScopeKey={`fixture:active-window:${mode}:${fontSize ?? 'default'}`}
                    textareaRef={{ current: null }}
                    draft={draft}
                    disabled={false}
                    hasPty
                    canSend
                    autocomplete={{ mode: 'none' }}
                    mentionFiles={{ files: [], loading: false, failed: false }}
                    activeSuggestion={0}
                    notices={[]}
                    imageAttachments={[]}
                    sendButtonDisabled
                    isWorking={false}
                    attachDisabled={false}
                    dictationDisabled={false}
                    isDictating={false}
                    isDictationHoldMode={false}
                    imeEnterGesture={IME}
                    onDraftChange={noop}
                    onTextareaSelect={noop}
                    onKeyDown={noop}
                    onImeSettled={noop}
                    onPaste={noop}
                    pickerListboxId={`fixture-picker-${mode}`}
                    onChoosePickerItem={noop}
                    onRetrySkills={noop}
                    onChooseMentionFile={noop}
                    onRemoveImageAttachment={noop}
                    onAttach={noop}
                    onDictationToggle={noop}
                    onDictationHoldStart={noop}
                    onDictationHoldEnd={noop}
                    onSend={noop}
                    sessionOptionsSurface={null}
                    sessionOptionsSnapshot={[]}
                    contextUsage={{
                      usedTokens: 24_000,
                      windowTokens: 100_000,
                      percentage: 24,
                      estimated: false,
                      rows: []
                    }}
                    workspaceControl={<NativeChatComposerWorkspacePopover terminalTabId={tab.id} />}
                  />
                </NativeChatDock>
              </NativeChatHeaderSlotContext>
            </div>
          </div>
        </div>
      </DndContext>
    </ConfirmationDialogProvider>
  )
}

export const botHome = createActiveWindowFixture('botHome', {
  draft: '请继续核对侧栏长名称留白与中文长段阅读节奏。'
})
export const workerChat = createActiveWindowFixture('worker')
export const projectChat = createActiveWindowFixture('project')
export const narrowWindow = createActiveWindowFixture('botHome', {
  width: 820,
  draft: '窄窗下核对中文排版与按钮热区。'
})
export const customUserFontSize = createActiveWindowFixture('botHome', {
  fontSize: 19,
  codeFontSize: 16,
  draft: '用户自定义 19px 字号偏好保持生效。'
})
export const reducedTransparency = createActiveWindowFixture('botHome', { reduceEffects: true })
export const workspacePopoverOpen = createActiveWindowFixture('project', {
  clickSelector: '[data-composer-workspace-trigger]'
})
export const turnOutlineOpen = createActiveWindowFixture('botHome', {
  clickSelector: '[data-native-chat-outline-trigger]'
})
export const sessionActivityOpen = createActiveWindowFixture('botHome', {
  clickSelector: '[data-native-chat-session-activity-trigger]'
})
export const sidebarNavOpen = createActiveWindowFixture('botHome', {
  keyOpenSelector: '[data-sidebar-app-nav-trigger]'
})
export const statusMenuOpen = createActiveWindowFixture('botHome', {
  keyOpenSelector: '[data-sidebar-status-trigger]'
})
