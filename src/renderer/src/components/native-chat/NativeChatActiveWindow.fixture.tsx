import { useMemo, useState } from 'react'
import { DndContext } from '@dnd-kit/core'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { stubBots } from '../../component-fixtures/fixture-bots'
import { useAppStore } from '@/store'
import { getDefaultSettings } from '../../../../shared/orca-profiles/constants'
import type { Tab } from '../../../../shared/workspace-layout/tab-groups/tab-types'
import { makeFolderWorkspace } from '@/store/folder-workspaces/folder-workspace.test-fixture'
import {
  folderWorkspaceKey,
  worktreeWorkspaceKey
} from '../../../../shared/workspace/identity/workspace-scope'
import {
  buildActiveWindowMessages,
  FIXTURE_BOT_HOME_ID,
  FIXTURE_BOTS,
  FIXTURE_PROJECT_WORKTREE,
  FIXTURE_REPO,
  FIXTURE_WORKER_WORKTREE,
  type ActiveWindowMode
} from './native-chat-active-window-data'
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

function ActiveWindowScene({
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
          className="flex h-[840px] w-full flex-row overflow-hidden rounded-xl border border-border bg-background text-foreground shadow-sm"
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
              className="h-(--workspace-tab-row-height) shrink-0 border-b border-border bg-tab-bar"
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

function windowFixture(
  mode: ActiveWindowMode,
  options: {
    width?: number
    fontSize?: number
    codeFontSize?: number
    draft?: string
    reduceEffects?: boolean
    clickSelector?: string
    keyOpenSelector?: string
  } = {}
) {
  const worktreeId =
    mode === 'botHome'
      ? FIXTURE_BOT_HOME_ID
      : mode === 'worker'
        ? FIXTURE_WORKER_WORKTREE.id
        : FIXTURE_PROJECT_WORKTREE.id
  const tab: Tab & { contentType: 'agent-session' } = {
    id: `tab-${mode}`,
    entityId: mode === 'botHome' ? 'chat-atlas' : `session-${mode}`,
    worktreeId,
    executionHostId: 'local',
    groupId: `group-${mode}`,
    contentType: 'agent-session',
    agentSessionAgent: 'claude',
    label:
      mode === 'botHome'
        ? '主聊天'
        : mode === 'worker'
          ? 'chinese_typography_workspace_review'
          : 'orca-studio-desktop · trunk',
    customLabel: null,
    color: null,
    sortOrder: 0,
    createdAt: 1,
    isPinned: mode === 'botHome'
  }
  const activeKey =
    mode === 'botHome' ? folderWorkspaceKey('fw-atlas') : worktreeWorkspaceKey(worktreeId)
  return defineFixture({
    width: options.width ?? 1180,
    store: {
      activeView: 'terminal',
      sidebarOpen: true,
      sidebarWidth: 280,
      statusBarVisible: true,
      workspaceSessionReady: true,
      activeWorktreeId: worktreeId,
      activeWorkspaceKey: activeKey,
      repos: [FIXTURE_REPO],
      worktreesByRepo: { [FIXTURE_REPO.id]: [FIXTURE_PROJECT_WORKTREE, FIXTURE_WORKER_WORKTREE] },
      folderWorkspaces: FIXTURE_BOTS.map((entry) =>
        makeFolderWorkspace({
          id: entry.folderWorkspaceId,
          projectGroupId: 'bots',
          name: entry.name,
          folderPath: `/fictional/bots/${entry.folder}`
        })
      ),
      unifiedTabsByWorktree: { [worktreeId]: [tab] },
      groupsByWorktree: {
        [worktreeId]: [{ id: tab.groupId, worktreeId, activeTabId: tab.id, tabOrder: [tab.id] }]
      },
      activeGroupIdByWorktree: { [worktreeId]: tab.groupId },
      layoutByWorktree: { [worktreeId]: { type: 'leaf', groupId: tab.groupId } }
    },
    setup: () => {
      document.documentElement.toggleAttribute(
        'data-reduce-effects',
        Boolean(options.reduceEffects)
      )
      useAppStore.setState((state) => ({
        settings: {
          ...getDefaultSettings('/fictional/home'),
          ...state.settings,
          experimentalAppRail: true,
          machineName: 'Fictional-Studio-Mac'
        }
      }))
      stubBots([...FIXTURE_BOTS])
    },
    render: () => (
      <ActiveWindowScene
        mode={mode}
        tab={tab}
        fontSize={options.fontSize}
        codeFontSize={options.codeFontSize}
        draft={options.draft}
      />
    ),
    interact:
      options.clickSelector || options.keyOpenSelector
        ? (frame) => {
            const selector = options.clickSelector ?? options.keyOpenSelector!
            const button = frame.querySelector<HTMLButtonElement>(selector)
            if (!button) {
              throw new Error(`Missing interactive control: ${selector}`)
            }
            if (options.keyOpenSelector) {
              button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
            } else {
              button.click()
            }
          }
        : undefined
  })
}

export const botHome = windowFixture('botHome', {
  draft: '请继续核对侧栏长名称留白与中文长段阅读节奏。'
})
export const workerChat = windowFixture('worker')
export const projectChat = windowFixture('project')
export const narrowWindow = windowFixture('botHome', {
  width: 820,
  draft: '窄窗下核对中文排版与按钮热区。'
})
export const customUserFontSize = windowFixture('botHome', {
  fontSize: 19,
  codeFontSize: 16,
  draft: '用户自定义 19px 字号偏好保持生效。'
})
export const reducedTransparency = windowFixture('botHome', { reduceEffects: true })
export const workspacePopoverOpen = windowFixture('project', {
  clickSelector: '[data-composer-workspace-trigger]'
})
export const turnOutlineOpen = windowFixture('botHome', {
  clickSelector: '[data-native-chat-outline-trigger]'
})
export const sessionActivityOpen = windowFixture('botHome', {
  clickSelector: '[data-native-chat-session-activity-trigger]'
})
export const sidebarNavOpen = windowFixture('botHome', {
  keyOpenSelector: '[data-sidebar-app-nav-trigger]'
})
export const statusMenuOpen = windowFixture('botHome', {
  keyOpenSelector: '[data-sidebar-status-trigger]'
})
