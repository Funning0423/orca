import { useState } from 'react'
import { DndContext } from '@dnd-kit/core'
import { ChevronDown, Folder, GitBranch, Home, MessageSquare, Plug, Sparkles } from 'lucide-react'
import { AppShellLeftColumn } from '@/app-shell/chrome/AppShellLeftColumn'
import { TitlebarLeftControls } from '@/app-shell/chrome/TitlebarLeftControls'
import { useAppChromeLayout } from '@/app-shell/chrome/use-app-chrome-layout'
import { SidebarToggleIcon } from '@/components/icons/SidebarToggleIcon'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useDockMagnification } from '@/hooks/use-dock-magnification'
import { useAppStore } from '@/store'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { AppRail } from '../app-rail/AppRail'
import { BotSidebarChats } from '../bots/BotSidebarChats'
import { ConfirmationDialogProvider } from '../dismiss/confirmation/confirmation-dialog'
import { RepoMark } from '../repo/RepoMark'
import { SidebarBotsSplit, SidebarProjectsListSlot } from '../sidebar/SidebarBotsSplit'
import { SidebarContentViewport } from '../sidebar/SidebarContentViewport'
import SidebarHeader from '../sidebar/chrome/SidebarHeader'
import SidebarNav from '../sidebar/chrome/SidebarNav'
import SidebarToolbar from '../sidebar/chrome/SidebarToolbar'
import WorktreeCard from '../sidebar/workspace-card/surface/WorktreeCard'
import { getWorktreeCardContentIndent } from '../sidebar/worktree-list/rows/indentation'
import TabBar from './TabBar'
import {
  FIXTURE_BOT_HOME_ID,
  FIXTURE_PROJECT_WORKTREE,
  FIXTURE_REPO,
  FIXTURE_WORKER_WORKTREE
} from '../native-chat/native-chat-active-window-data'
import { GROUP_ID, SHARED_STORE, TWO_TABS } from './tab-bar-apple-glass-showcase.test-fixture'
import {
  setupTenFixGlass,
  VERIFY_BOT,
  VERIFY_CHAT_TREE
} from './apple-glass-ten-fix-scenes.test-fixture'

const noop = (): void => {}
const GROUPED_INDENT = getWorktreeCardContentIndent({
  isGrouped: true,
  groupDepth: 0,
  lineageDepth: 0
})
const EXTRA_PROJECT_WORKTREE = {
  ...FIXTURE_PROJECT_WORKTREE,
  id: 'extra-wt-1',
  branch: 'tab-bar-hover-polish'
}

function ComposerPopoverDock() {
  const [open, setOpen] = useState(false)
  const dockRef = useDockMagnification<HTMLDivElement>({
    amplitude: 0.14,
    influenceRadius: 84,
    freezeOnPress: true
  })

  return (
    <div
      data-native-chat-root="true"
      className="native-chat-composer-floating mx-auto mt-auto mb-3 flex w-full max-w-[660px] flex-col gap-2 rounded-2xl border border-border/70 bg-background/88 px-3.5 py-2.5 shadow-sm"
    >
      <div className="text-[13px] text-muted-foreground">继续，验证弹窗零漂移与间距…</div>
      <div ref={dockRef} data-native-chat-composer-toolbar="" className="flex items-center gap-1.5">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              data-dock-magnify-item=""
              data-composer-motion-item=""
              data-test-model-trigger=""
              className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border/60 bg-background/80 px-2.5 text-[12px] font-medium text-foreground shadow-xs"
            >
              <Sparkles className="size-3.5 text-muted-foreground" />
              <span>Gemini 4 Neon XHigh</span>
              <ChevronDown className="size-3 text-muted-foreground" />
            </button>
          </PopoverTrigger>
          <PopoverContent side="top" align="start" data-test-model-popover="" className="w-[248px]">
            <div className="px-2 py-1 text-[11px] font-medium text-muted-foreground">模型选择</div>
            {['Gemini 4 Neon XHigh', 'Gemini 4 Carbon High', 'Claude Opus 4.7'].map((model) => (
              <div
                key={model}
                className="flex items-center justify-between rounded-md px-2 py-1.5 text-[12.5px] text-foreground hover:bg-accent"
              >
                <span>{model}</span>
                {model === 'Gemini 4 Neon XHigh' ? (
                  <span className="text-[11px] text-primary">已选</span>
                ) : null}
              </div>
            ))}
          </PopoverContent>
        </Popover>
        <button
          type="button"
          data-dock-magnify-item=""
          data-composer-motion-item=""
          className="inline-flex h-7 items-center rounded-full border border-border/60 bg-background/80 px-2.5 text-[12px] text-muted-foreground"
        >
          完整访问
        </button>
      </div>
    </div>
  )
}

function InteractiveMotionWindow() {
  const layout = useAppChromeLayout()
  const leftOpen = useAppStore((s) => s.sidebarOpen)
  const toggleLeft = useAppStore((s) => s.toggleSidebar)
  const [rightOpen, setRightOpen] = useState(true)
  const [botsOpen, setBotsOpen] = useState(true)
  const [stickyCollapsed, setStickyCollapsed] = useState(false)

  const sidebarList = (
    <div
      data-sidebar-content-shell=""
      data-sidebar-open={leftOpen ? 'true' : 'false'}
      className="relative flex h-full min-h-0 flex-col overflow-hidden bg-worktree-sidebar text-worktree-sidebar-foreground"
      style={{ width: leftOpen ? 260 : 0 }}
    >
      <div
        data-sidebar-motion-stage=""
        className="flex min-h-0 flex-1 flex-col"
        style={{ minWidth: 260 }}
      >
        <SidebarContentViewport>
          <SidebarNav />
          <SidebarBotsSplit>
            <div className="flex flex-col gap-1 py-1.5">
              <button
                type="button"
                data-test-toggle-bots=""
                onClick={() => setBotsOpen((v) => !v)}
                className="mx-1 flex h-6 items-center justify-between rounded-md px-2 text-[11px] font-medium text-muted-foreground hover:bg-accent/50"
              >
                <span>Bots</span>
                <ChevronDown className="size-3" />
              </button>
              <div data-orca-collapse={botsOpen ? 'open' : 'closed'} data-test-bots-collapse="">
                <div>
                  <div className="mx-1 flex h-8 items-center rounded-lg border border-transparent pl-[5px] text-[13px] font-medium">
                    <span className="mr-2 flex size-5 shrink-0 items-center justify-center rounded-full bg-accent text-[10px] font-semibold text-accent-foreground">
                      G
                    </span>
                    <span data-test-bot-title="" className="truncate">
                      Gemini
                    </span>
                  </div>
                  <BotSidebarChats
                    bot={VERIFY_BOT}
                    tree={VERIFY_CHAT_TREE}
                    workspaces={[FIXTURE_WORKER_WORKTREE]}
                    allWorkspaces={[FIXTURE_WORKER_WORKTREE]}
                    lineageChildrenByParentIdentity={new Map()}
                    activeLine={undefined}
                    steps={{}}
                    onStep={noop}
                    showOlder={false}
                    onToggleOlder={noop}
                    onOpen={noop}
                  />
                </div>
              </div>
            </div>
          </SidebarBotsSplit>
          <div data-sidebar-projects-module="" className="flex min-h-0 shrink flex-col">
            <SidebarHeader onWorkspaceBoardMenuOpenChange={noop} collapsible />
            <SidebarProjectsListSlot botsShown>
              <div
                data-test-projects-scrollport=""
                className="worktree-sidebar-scrollbar relative max-h-[112px] overflow-y-auto pb-2"
              >
                <button
                  type="button"
                  data-repo-header-id="repo-sticky-gemini"
                  data-worktree-sticky-header-active=""
                  data-test-sticky-gemini=""
                  onClick={() => setStickyCollapsed((v) => !v)}
                  className="sticky top-0 z-10 flex h-8 w-full items-center gap-2 pr-2 text-left text-[13px] font-medium"
                  style={{ paddingLeft: 10 }}
                >
                  <RepoMark repo={FIXTURE_REPO} />
                  <span className="truncate">Gemini</span>
                  <span className="ml-auto text-[11px] text-muted-foreground">
                    {stickyCollapsed ? '已收起' : '3'}
                  </span>
                </button>
                <div className="flex flex-col gap-0.5 pt-0.5">
                  {(stickyCollapsed
                    ? [FIXTURE_PROJECT_WORKTREE, EXTRA_PROJECT_WORKTREE]
                    : [FIXTURE_PROJECT_WORKTREE, FIXTURE_WORKER_WORKTREE, EXTRA_PROJECT_WORKTREE]
                  ).map((wt) => (
                    <WorktreeCard
                      key={wt.id}
                      worktree={wt}
                      repo={FIXTURE_REPO}
                      hideRepoBadge
                      isActive={false}
                      isActiveSurface={false}
                      flushSurface
                      contentIndent={GROUPED_INDENT}
                    />
                  ))}
                </div>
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
    <ConfirmationDialogProvider>
      <DndContext>
        <div
          className="overflow-hidden p-4"
          style={{
            background:
              'linear-gradient(135deg, rgb(224 232 246) 0%, rgb(241 244 250) 50%, rgb(219 228 242) 100%)'
          }}
        >
          <div className="flex h-[780px] w-full flex-row overflow-hidden rounded-2xl text-foreground shadow-[0_24px_60px_-18px_rgb(0_0_0/0.28)]">
            <AppShellLeftColumn
              layout={layout}
              titlebarLeftControls={<TitlebarLeftControls layout={layout} />}
              rail={<AppRail listVisible={layout.sidebarOpen} style={layout.leftSidebarStyle} />}
              list={sidebarList}
            />
            <div
              data-workspace-shell-content=""
              data-workspace-chrome=""
              className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
            >
              <div data-app-page-column="" className="flex min-h-0 min-w-0 flex-1 flex-col">
                <div className="workspace-tab-drag-strip h-[4px] shrink-0 bg-tab-bar" />
                <div className="group/tab-group relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                  <div
                    className="flex h-(--workspace-tab-row-height) shrink-0 items-stretch bg-tab-bar"
                    data-tab-group-strip-id={GROUP_ID}
                    data-whole-tab-dock=""
                  >
                    <div className="@container/tab-strip flex min-w-0 flex-1 items-stretch">
                      <TabBar
                        tabs={[]}
                        agentSessionTabs={TWO_TABS}
                        tabBarOrder={TWO_TABS.map((t) => t.id)}
                        activeTabId={TWO_TABS[0]!.id}
                        activeTabType="agent-session"
                        worktreeId={FIXTURE_BOT_HOME_ID}
                        groupId={GROUP_ID}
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
                    data-tab-group-body-id={GROUP_ID}
                    data-chat-tab-body=""
                    className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-chat-canvas p-5"
                  >
                    <div className="mb-4 flex items-center gap-2">
                      <button
                        type="button"
                        data-test-toggle-left=""
                        onClick={toggleLeft}
                        className="rounded-full border border-border bg-background px-3 py-1 text-xs"
                      >
                        Toggle Left ({leftOpen ? 'open' : 'closed'})
                      </button>
                      <button
                        type="button"
                        data-test-toggle-right=""
                        onClick={() => setRightOpen((v) => !v)}
                        className="rounded-full border border-border bg-background px-3 py-1 text-xs"
                      >
                        Toggle Right ({rightOpen ? 'open' : 'closed'})
                      </button>
                    </div>
                    <ComposerPopoverDock />
                  </div>
                </div>
              </div>
            </div>
            <div
              data-right-sidebar-container=""
              data-right-sidebar-open={rightOpen ? 'true' : 'false'}
              className="relative flex shrink-0 flex-row overflow-hidden"
              style={{ width: rightOpen ? 292 : 0 }}
            >
              <div data-right-sidebar-glass-outline="" aria-hidden="true" />
              <div
                data-right-sidebar-shell=""
                data-right-sidebar-open={rightOpen ? 'true' : 'false'}
                data-right-sidebar-panel=""
                className="flex h-full w-[292px] flex-col overflow-hidden bg-sidebar"
              >
                <div className="right-sidebar-header-drag right-sidebar-header-inset flex h-(--app-header-height) min-h-(--app-header-height) items-center justify-between overflow-hidden">
                  <div
                    data-right-sidebar-pill-track=""
                    className="flex min-w-0 shrink items-center gap-1"
                  >
                    {[
                      { id: 'bot-home', label: '主页', Icon: Home, active: false },
                      { id: 'connectors', label: '连接器', Icon: Plug, active: false },
                      { id: 'bot-chats', label: '聊天', Icon: MessageSquare, active: true },
                      { id: 'files', label: '文件', Icon: Folder, active: false }
                    ].map(({ id, label, Icon, active }) => (
                      <button
                        key={id}
                        type="button"
                        data-activity-item-id={id}
                        aria-current={active ? 'page' : undefined}
                        className="flex items-center gap-1.5 px-2 text-xs font-medium"
                      >
                        <Icon className="size-3.5 shrink-0" />
                        {active ? <span>{label}</span> : null}
                      </button>
                    ))}
                  </div>
                  <button type="button" className="sidebar-toggle flex items-center justify-center">
                    <SidebarToggleIcon side="right" size={16} />
                  </button>
                </div>
                <div data-right-sidebar-body-card="" className="flex min-h-0 flex-1 flex-col p-3">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <GitBranch className="size-3.5" />
                    <span>右侧栏液态玻璃内容</span>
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

export const interactiveShowcase = defineFixture({
  width: 1320,
  store: SHARED_STORE,
  setup: () =>
    setupTenFixGlass({
      headerInk: 'dark',
      searchInk: 'dark',
      sidebarInk: 'dark',
      footerInk: 'dark',
      tabsInk: 'dark'
    }),
  render: () => <InteractiveMotionWindow />
})
