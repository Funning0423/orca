import { useLayoutEffect, useRef, useState } from 'react'
import { DndContext } from '@dnd-kit/core'
import {
  ChevronDown,
  FileCode2,
  GitBranch,
  Home,
  MessageSquare,
  Plug,
  Sparkles,
  X
} from 'lucide-react'
import { AppShellLeftColumn } from '@/app-shell/chrome/AppShellLeftColumn'
import { TitlebarLeftControls } from '@/app-shell/chrome/TitlebarLeftControls'
import { useAppChromeLayout } from '@/app-shell/chrome/use-app-chrome-layout'
import { SidebarToggleIcon } from '@/components/icons/SidebarToggleIcon'
import { useAppStore } from '@/store'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { AppRail } from '../app-rail/AppRail'
import { APP_RAIL_WIDTH } from '../app-rail/app-rail-layout'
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
  FIXTURE_REPO,
  FIXTURE_WORKER_WORKTREE
} from '../native-chat/native-chat-active-window-data'
import { GROUP_ID } from './tab-bar-apple-glass-showcase.test-fixture'
import { VERIFY_BOT, VERIFY_CHAT_TREE } from './apple-glass-ten-fix-scenes.test-fixture'
import {
  ComposerPopoverDock,
  HIGH_DENSITY_STORE,
  HIGH_DENSITY_WORKTREES,
  RICH_CHAT_TURNS,
  setupHighDensityGlass,
  THREE_TABS
} from './high-density-glass-motion.test-fixture'

const noop = (): void => {}
const GROUPED_INDENT = getWorktreeCardContentIndent({
  isGrouped: true,
  groupDepth: 0,
  lineageDepth: 0
})

function InteractiveMotionWindow({ darkBackdrop = false }: { darkBackdrop?: boolean }) {
  const layout = useAppChromeLayout()
  const leftOpen = useAppStore((s) => s.sidebarOpen)
  const toggleLeft = useAppStore((s) => s.toggleSidebar)
  const [rightOpen, setRightOpen] = useState(true)
  const [rightAnimating, setRightAnimating] = useState(false)
  const prevRightOpenRef = useRef(true)
  useLayoutEffect(() => {
    if (prevRightOpenRef.current === rightOpen) {
      return
    }
    prevRightOpenRef.current = rightOpen
    setRightAnimating(true)
    document.documentElement.dataset.rightSidebarAnimating = 'true'
    const timer = window.setTimeout(() => {
      setRightAnimating(false)
      delete document.documentElement.dataset.rightSidebarAnimating
    }, 280)
    return () => {
      window.clearTimeout(timer)
      delete document.documentElement.dataset.rightSidebarAnimating
    }
  }, [rightOpen])
  const [activeTabId, setActiveTabId] = useState(THREE_TABS[1]!.id)

  const sidebarList = (
    <div
      data-sidebar-content-shell=""
      data-sidebar-expanded-width={layout.sidebarWidth}
      data-sidebar-open={leftOpen ? 'true' : 'false'}
      className="relative flex h-full min-h-0 flex-col overflow-hidden bg-worktree-sidebar text-worktree-sidebar-foreground"
      style={{ width: leftOpen ? layout.sidebarWidth : APP_RAIL_WIDTH }}
    >
      <div
        data-sidebar-motion-stage=""
        className="flex min-h-0 flex-1 flex-col"
        style={{ width: layout.sidebarWidth, minWidth: layout.sidebarWidth }}
      >
        <SidebarContentViewport>
          <SidebarNav />
          <SidebarBotsSplit>
            <div className="flex flex-col gap-1 py-1.5">
              <div className="mx-1 flex h-6 items-center justify-between rounded-md px-2 text-[11px] font-medium text-muted-foreground">
                <span>Bots</span>
                <ChevronDown className="size-3" />
              </div>
              <div className="mx-1 flex h-8 items-center rounded-lg pl-[5px] text-[13px] font-medium">
                <span className="mr-2 flex size-5 shrink-0 items-center justify-center rounded-full bg-accent text-[10px] font-semibold text-accent-foreground">
                  G
                </span>
                <span className="truncate">Gemini</span>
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
          </SidebarBotsSplit>
          <div data-sidebar-projects-module="" className="flex min-h-0 shrink flex-col">
            <SidebarHeader onWorkspaceBoardMenuOpenChange={noop} collapsible />
            <SidebarProjectsListSlot botsShown>
              <div
                data-test-projects-scrollport=""
                className="worktree-sidebar-scrollbar relative max-h-[380px] overflow-y-auto pb-2"
              >
                <button
                  type="button"
                  data-repo-header-id="repo-sticky-gemini"
                  data-worktree-sticky-header-active=""
                  className="sticky top-0 z-10 flex h-8 w-full items-center gap-2 pr-2 text-left text-[13px] font-medium"
                  style={{ paddingLeft: 10 }}
                >
                  <RepoMark repo={FIXTURE_REPO} />
                  <span className="truncate">orca-ui</span>
                  <span className="ml-auto text-[11px] text-muted-foreground">28</span>
                </button>
                <div className="flex flex-col gap-0.5 pt-0.5">
                  {HIGH_DENSITY_WORKTREES.map((wt, idx) => (
                    <WorktreeCard
                      key={wt.id}
                      worktree={wt}
                      repo={FIXTURE_REPO}
                      hideRepoBadge
                      isActive={idx === 0}
                      isActiveSurface={idx === 0}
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
          data-test-window-frame=""
          className="relative flex h-[820px] w-[1320px] flex-row overflow-hidden text-foreground"
          style={{
            background: darkBackdrop
              ? 'radial-gradient(circle at 12% 18%, rgb(46 58 92) 0%, rgb(18 22 34) 48%, rgb(28 24 44) 100%)'
              : 'linear-gradient(135deg, rgb(214 226 244) 0%, rgb(238 242 250) 50%, rgb(206 218 238) 100%)'
          }}
        >
          {!leftOpen ? (
            <div
              aria-hidden="true"
              data-test-native-close-preview=""
              className="pointer-events-none absolute top-[8px] left-[8px] z-30 flex size-[32px] items-center justify-center"
              style={{ color: darkBackdrop ? 'rgb(231 229 225)' : 'rgb(24 26 30)' }}
            >
              <X size={13} strokeWidth={2.2} />
            </div>
          ) : null}
          <AppShellLeftColumn
            layout={layout}
            titlebarLeftControls={<TitlebarLeftControls layout={layout} />}
            rail={
              <AppRail
                listVisible={layout.sidebarOpen}
                reservedWorkspacesButton={layout.workspaceChromeActive}
                style={layout.leftSidebarStyle}
              />
            }
            list={sidebarList}
          />
          <div
            data-workspace-shell-content=""
            data-workspace-chrome=""
            className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
          >
            <div data-app-page-column="" className="flex min-h-0 min-w-0 flex-1 flex-col">
              <div
                data-workspace-sidebar-seam=""
                className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
              >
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
                        agentSessionTabs={THREE_TABS}
                        tabBarOrder={THREE_TABS.map((t) => t.id)}
                        activeTabId={activeTabId}
                        activeTabType="agent-session"
                        worktreeId={FIXTURE_BOT_HOME_ID}
                        groupId={GROUP_ID}
                        expandedPaneByTabId={{}}
                        showAgentLaunchItems={false}
                        onActivate={setActiveTabId}
                        onActivateAgentSession={setActiveTabId}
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
                    className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-chat-canvas p-4"
                  >
                    <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          data-test-toggle-left=""
                          onClick={toggleLeft}
                          className="rounded-full border border-border bg-background/80 px-3 py-1 text-xs font-medium"
                        >
                          Toggle Left ({leftOpen ? 'open' : 'closed'})
                        </button>
                        <button
                          type="button"
                          data-test-toggle-right=""
                          onClick={() => setRightOpen((v) => !v)}
                          className="rounded-full border border-border bg-background/80 px-3 py-1 text-xs font-medium"
                        >
                          Toggle Right ({rightOpen ? 'open' : 'closed'})
                        </button>
                      </div>
                      <span className="text-xs text-muted-foreground">活动 4 · 28 工作树</span>
                    </div>
                    <div
                      data-native-chat-scroll=""
                      className="worktree-sidebar-scrollbar mb-3 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1"
                    >
                      <div className="rounded-xl border border-border/70 bg-background/70 p-3 text-xs">
                        <div className="mb-2 font-medium text-muted-foreground">
                          2 个已更改的文件 +62
                        </div>
                        <div className="flex flex-col gap-1.5 font-mono text-[11px]">
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5">
                              <FileCode2 className="size-3.5 text-muted-foreground" />
                              AppShellLeftColumn.tsx
                            </span>
                            <span className="text-workspace-status-review">+77 -80</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5">
                              <FileCode2 className="size-3.5 text-muted-foreground" />
                              src/renderer/src/assets/main.css
                            </span>
                            <span className="text-workspace-status-review">+372 -199</span>
                          </div>
                        </div>
                      </div>
                      {RICH_CHAT_TURNS.map((turn) => (
                        <div
                          key={turn.id}
                          className={
                            turn.role === 'user'
                              ? 'ml-auto max-w-[76%] rounded-2xl border border-border/60 bg-muted/70 px-3.5 py-2.5 text-[13px] leading-relaxed'
                              : 'rounded-2xl border border-border/50 bg-background/65 px-3.5 py-2.5 text-[13px] leading-relaxed'
                          }
                        >
                          <div className="mb-1 text-[12px] font-semibold text-foreground">
                            {turn.title}
                          </div>
                          <p className="text-muted-foreground">{turn.body}</p>
                          {turn.code ? (
                            <pre className="mt-2 overflow-x-auto rounded-lg bg-muted/80 p-2 font-mono text-[11px] text-foreground">
                              <code>{turn.code}</code>
                            </pre>
                          ) : null}
                        </div>
                      ))}
                    </div>
                    <ComposerPopoverDock />
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div
            data-right-sidebar-container=""
            data-right-sidebar-open={rightOpen ? 'true' : 'false'}
            data-right-sidebar-animating={rightAnimating ? 'true' : undefined}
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
                <div className="right-sidebar-activity-strip flex min-w-0 flex-1 items-center self-stretch overflow-hidden pl-2">
                  <div
                    data-right-sidebar-pill-track=""
                    className="flex min-w-0 shrink items-center"
                  >
                    <div className="flex min-w-0 shrink items-center gap-[var(--orca-pill-item-gap)]">
                      {[
                        { id: 'bot-home', label: '主页', Icon: Home, active: true },
                        { id: 'connectors', label: '连接器', Icon: Plug, active: false },
                        { id: 'bot-chats', label: '聊天', Icon: MessageSquare, active: false }
                      ].map(({ id, label, Icon, active }) => (
                        <button
                          key={id}
                          type="button"
                          data-activity-item-id={id}
                          aria-current={active ? 'page' : undefined}
                          className="flex shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 text-xs font-medium"
                        >
                          <Icon className="size-3.5 shrink-0" />
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center pl-[var(--orca-pill-control-gap)]">
                  <button
                    type="button"
                    onClick={() => setRightOpen(false)}
                    className="sidebar-toggle flex items-center justify-center"
                  >
                    <SidebarToggleIcon side="right" size={16} />
                  </button>
                </div>
              </div>
              <div
                data-right-sidebar-body-card=""
                className="flex min-h-0 flex-1 flex-col gap-3 p-3.5"
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Sparkles className="size-4 text-primary" />
                  <span>Gemini</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <GitBranch className="size-3.5" />
                  <span>chat-tabbar-glass-polish · 高密度实测</span>
                </div>
                <div className="rounded-xl border border-border/50 bg-background/50 p-2.5 text-xs text-muted-foreground">
                  右侧栏顶栏药丸四边统一 3px 内缩，底缘距此卡片顶缘精确 8px。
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
  store: HIGH_DENSITY_STORE,
  setup: () => setupHighDensityGlass(false),
  render: () => <InteractiveMotionWindow darkBackdrop={false} />
})

export const interactiveShowcaseDark = defineFixture({
  width: 1320,
  store: HIGH_DENSITY_STORE,
  setup: () => setupHighDensityGlass(true),
  render: () => <InteractiveMotionWindow darkBackdrop={true} />
})
