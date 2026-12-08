import { useState } from 'react'
import { DndContext } from '@dnd-kit/core'
import { PanelRight } from 'lucide-react'
import { defineFixture } from '../../component-fixtures/component-fixture'
import type { Tab } from '../../../../shared/workspace-layout/tab-groups/tab-types'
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
import NewExternalWorktreesInboxLine from '../sidebar/worktree-list/listing/NewExternalWorktreesInboxLine'
import TabBar from './TabBar'
import { NativeChatMessageList } from '../native-chat/NativeChatMessageList'
import { nativeChatAppearanceStyle } from '../native-chat/appearance/native-chat-appearance-style'
import {
  FIXTURE_BOT_HOME_ID,
  FIXTURE_PROJECT_WORKTREE,
  FIXTURE_REPO,
  FIXTURE_WORKER_WORKTREE
} from '../native-chat/native-chat-active-window-data'
import {
  CHAT_MESSAGES,
  GROUP_ID,
  MANY_TABS,
  SHARED_STORE,
  TWO_TABS,
  setupAppleGlassFixture
} from './tab-bar-apple-glass-showcase.test-fixture'

const noop = (): void => {}
const SHOWCASE_SESSION = {
  agent: 'claude' as const,
  sessionId: 'session-tab-home',
  status: 'ready' as const,
  readPhase: 'ready' as const,
  messages: CHAT_MESSAGES,
  hasMore: false,
  loadingEarlier: false,
  olderHistoryGeneration: 0,
  loadEarlier: async () => 'applied' as const
}

function MessySplitBackdrop({
  children,
  variant
}: {
  children: React.ReactNode
  variant: 'split-text' | 'colorful' | 'dark-split'
}) {
  const bg =
    variant === 'colorful'
      ? 'linear-gradient(105deg, #0f1116 0%, #11131a 42%, #1d57c9 44%, #2667de 64%, #0d9488 86%, #d97706 100%)'
      : variant === 'dark-split'
        ? 'linear-gradient(90deg, #0c0e14 0%, #161b26 55%, #1d4ed8 78%, #090b10 100%)'
        : 'linear-gradient(90deg, #f3f4f6 0%, #eceef2 76%, #0b0d12 77%, #0b0d12 100%)'
  return (
    <div className="relative overflow-hidden p-4" style={{ background: bg }}>
      {variant === 'split-text' ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-[340px] select-none overflow-hidden px-3 py-4 font-sans text-xs leading-6 text-black/65"
        >
          {Array.from({ length: 28 }, (_, i) => (
            <div key={i} className="truncate font-medium">
              {i % 2 === 0
                ? '每日数据同步报表明细 · WindowServer 渲染帧率采样与背景干扰文字测试行 9482'
                : '项目工作区路径 /Users/shineanl/orca/workspaces/chat-tabbar-glass-polish 详情'}
            </div>
          ))}
        </div>
      ) : null}
      <div className="relative z-10">{children}</div>
    </div>
  )
}

function SidebarColumnScene() {
  const layout = useAppChromeLayout()
  const sidebarList = (
    <div
      data-sidebar-content-shell=""
      data-sidebar-open="true"
      className="relative flex h-full min-h-0 flex-col overflow-hidden bg-worktree-sidebar text-worktree-sidebar-foreground"
      style={{ width: 276 }}
    >
      <div data-sidebar-motion-stage="" className="flex min-h-0 flex-1 flex-col">
        <SidebarContentViewport>
          <SidebarNav />
          <SidebarBotsSplit>
            <SidebarBotsSection onOpenBot={noop} reorderable />
          </SidebarBotsSplit>
          <div data-sidebar-projects-module="" className="flex min-h-0 shrink flex-col">
            <SidebarHeader onWorkspaceBoardMenuOpenChange={noop} collapsible />
            <SidebarProjectsListSlot botsShown>
              <div className="flex flex-col gap-0.5 px-2 pb-2">
                <div className="flex items-center gap-1.5 px-1.5 py-1 text-xs font-medium text-muted-foreground">
                  <RepoMark repo={FIXTURE_REPO} />
                  <span className="truncate">{FIXTURE_REPO.displayName}</span>
                </div>
                <NewExternalWorktreesInboxLine
                  repoDisplayName={FIXTURE_REPO.displayName}
                  inboxCount={3}
                  pending={false}
                  error={null}
                  onReview={noop}
                />
                <WorktreeCard
                  worktree={FIXTURE_PROJECT_WORKTREE}
                  repo={FIXTURE_REPO}
                  isActive
                  isActiveSurface
                />
                <WorktreeCard
                  worktree={FIXTURE_WORKER_WORKTREE}
                  repo={FIXTURE_REPO}
                  isActive={false}
                  isActiveSurface={false}
                />
              </div>
            </SidebarProjectsListSlot>
          </div>
        </SidebarContentViewport>
        <div className="relative mt-auto shrink-0">
          <SidebarToolbar />
        </div>
      </div>
    </div>
  )
  return (
    <AppShellLeftColumn
      layout={layout}
      titlebarLeftControls={<TitlebarLeftControls layout={layout} />}
      rail={<AppRail listVisible={layout.sidebarOpen} style={layout.leftSidebarStyle} />}
      list={sidebarList}
    />
  )
}

function TabStripPreview({
  tabs,
  initialActiveId,
  showFloatingToggle = true
}: {
  tabs: (Tab & { contentType: 'agent-session' })[]
  initialActiveId: string
  showFloatingToggle?: boolean
}) {
  const [activeId, setActiveId] = useState(initialActiveId)
  return (
    <div data-workspace-chrome="" className="relative flex w-full flex-col">
      {showFloatingToggle ? (
        <div
          data-floating-right-sidebar-toggle=""
          className="absolute z-10 grid place-items-center"
        >
          <button
            type="button"
            aria-label="Toggle right sidebar"
            className="sidebar-toggle flex items-center justify-center"
          >
            <PanelRight className="size-4" />
          </button>
        </div>
      ) : null}
      <div className="group/tab-group flex min-w-0 flex-1 flex-col">
        <div
          className="flex h-(--workspace-tab-row-height) shrink-0 items-stretch bg-tab-bar"
          data-tab-group-strip-id={GROUP_ID}
          data-whole-tab-dock=""
        >
          <div className="@container/tab-strip flex min-w-0 flex-1 items-stretch pr-12">
            <TabBar
              tabs={[]}
              agentSessionTabs={tabs}
              tabBarOrder={tabs.map((t) => t.id)}
              activeTabId={activeId}
              activeTabType="agent-session"
              worktreeId={FIXTURE_BOT_HOME_ID}
              groupId={GROUP_ID}
              expandedPaneByTabId={{}}
              showAgentLaunchItems={false}
              onActivate={setActiveId}
              onActivateAgentSession={setActiveId}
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
      </div>
    </div>
  )
}

function FullWindowScene({ tabs }: { tabs: (Tab & { contentType: 'agent-session' })[] }) {
  return (
    <ConfirmationDialogProvider>
      <DndContext>
        <div className="flex h-[820px] w-full flex-row overflow-hidden rounded-2xl text-foreground shadow-[0_24px_60px_-18px_rgb(0_0_0/0.28)]">
          <SidebarColumnScene />
          <div
            data-workspace-shell-content=""
            data-workspace-chrome=""
            className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
          >
            <div
              data-floating-right-sidebar-toggle=""
              className="absolute z-10 grid place-items-center"
            >
              <button
                type="button"
                aria-label="Toggle right sidebar"
                className="sidebar-toggle flex items-center justify-center"
              >
                <PanelRight className="size-4" />
              </button>
            </div>
            <div data-app-page-column="" className="flex min-h-0 min-w-0 flex-1 flex-col">
              <div data-workspace-sidebar-seam="" className="flex min-h-0 min-w-0 flex-1 flex-col">
                <div className="workspace-tab-drag-strip h-[4px] shrink-0 bg-tab-bar" />
                <div className="group/tab-group relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                  <TabStripPreview
                    tabs={tabs}
                    initialActiveId={tabs[0]!.id}
                    showFloatingToggle={false}
                  />
                  <div
                    data-tab-group-body-id={GROUP_ID}
                    data-chat-tab-body=""
                    data-native-chat-root="true"
                    className="native-chat-appearance relative flex min-h-0 flex-1 flex-col overflow-hidden bg-chat-canvas"
                    style={nativeChatAppearanceStyle({})}
                  >
                    <NativeChatMessageList
                      session={SHOWCASE_SESSION}
                      isWorking={false}
                      expandSignal={false}
                      structuredAttachments
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </DndContext>
    </ConfirmationDialogProvider>
  )
}

export const fullWindowLightComplex = defineFixture({
  width: 1220,
  store: SHARED_STORE,
  setup: () => setupAppleGlassFixture('glass'),
  render: () => (
    <MessySplitBackdrop variant="split-text">
      <FullWindowScene tabs={TWO_TABS} />
    </MessySplitBackdrop>
  )
})

export const fullWindowDark = defineFixture({
  width: 1220,
  store: SHARED_STORE,
  setup: () => setupAppleGlassFixture('glass'),
  render: () => (
    <MessySplitBackdrop variant="dark-split">
      <FullWindowScene tabs={TWO_TABS} />
    </MessySplitBackdrop>
  )
})

export const tabBarCloseupFewTabs = defineFixture({
  width: 960,
  store: SHARED_STORE,
  setup: () => setupAppleGlassFixture('glass'),
  render: () => (
    <ConfirmationDialogProvider>
      <DndContext>
        <MessySplitBackdrop variant="split-text">
          <div className="py-1">
            <TabStripPreview tabs={TWO_TABS} initialActiveId={TWO_TABS[0]!.id} />
          </div>
        </MessySplitBackdrop>
      </DndContext>
    </ConfirmationDialogProvider>
  )
})

export const tabBarCloseupManyTabsColorful = defineFixture({
  width: 1120,
  store: SHARED_STORE,
  setup: () => setupAppleGlassFixture('glass'),
  render: () => (
    <ConfirmationDialogProvider>
      <DndContext>
        <MessySplitBackdrop variant="colorful">
          <div className="py-1">
            <TabStripPreview tabs={MANY_TABS} initialActiveId={MANY_TABS[4]!.id} />
          </div>
        </MessySplitBackdrop>
      </DndContext>
    </ConfirmationDialogProvider>
  )
})

export const tabBarCloseupSolid = defineFixture({
  width: 960,
  store: SHARED_STORE,
  setup: () => setupAppleGlassFixture('solid', true),
  render: () => (
    <ConfirmationDialogProvider>
      <DndContext>
        <div className="bg-background p-4">
          <TabStripPreview tabs={MANY_TABS.slice(0, 4)} initialActiveId={MANY_TABS[1]!.id} />
        </div>
      </DndContext>
    </ConfirmationDialogProvider>
  )
})

export const tabBarHoverCloseButton = defineFixture({
  width: 820,
  store: SHARED_STORE,
  setup: () => setupAppleGlassFixture('glass'),
  render: () => (
    <ConfirmationDialogProvider>
      <DndContext>
        <MessySplitBackdrop variant="split-text">
          <div className="py-1">
            <TabStripPreview tabs={TWO_TABS} initialActiveId={TWO_TABS[1]!.id} />
          </div>
        </MessySplitBackdrop>
      </DndContext>
    </ConfirmationDialogProvider>
  ),
  interact: (frame) => {
    const slot = frame.querySelector<HTMLElement>('[data-tab-strip-slot="tab-review"]')
    const tabEl = slot?.querySelector<HTMLElement>('[data-testid="sortable-tab"]')
    // Focus the tab itself so :focus-within reveals the × button cleanly without putting a focus outline on ×.
    tabEl?.focus({ preventScroll: true })
  }
})

export const sidebarCloseupMessyBackdrop = defineFixture({
  width: 340,
  store: SHARED_STORE,
  setup: () => setupAppleGlassFixture('glass'),
  render: () => (
    <ConfirmationDialogProvider>
      <DndContext>
        <MessySplitBackdrop variant="split-text">
          <div className="flex h-[760px] w-[288px] overflow-hidden rounded-2xl">
            <SidebarColumnScene />
          </div>
        </MessySplitBackdrop>
      </DndContext>
    </ConfirmationDialogProvider>
  )
})

export const chatBubblesCloseup = defineFixture({
  width: 820,
  store: SHARED_STORE,
  setup: () => setupAppleGlassFixture('glass'),
  render: () => (
    <ConfirmationDialogProvider>
      <MessySplitBackdrop variant="split-text">
        <div data-workspace-chrome="" className="overflow-hidden rounded-2xl">
          <div
            data-chat-tab-body=""
            data-native-chat-root="true"
            className="native-chat-appearance flex h-[760px] flex-col bg-chat-canvas"
            style={nativeChatAppearanceStyle({})}
          >
            <NativeChatMessageList
              session={SHOWCASE_SESSION}
              isWorking={false}
              expandSignal={false}
              structuredAttachments
            />
          </div>
        </div>
      </MessySplitBackdrop>
    </ConfirmationDialogProvider>
  )
})
