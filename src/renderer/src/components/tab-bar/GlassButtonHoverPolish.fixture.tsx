import { DndContext } from '@dnd-kit/core'
import { FileText, Home, MessageSquare, PanelRight, Plug } from 'lucide-react'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { ConfirmationDialogProvider } from '../dismiss/confirmation/confirmation-dialog'
import TabBar from './TabBar'
import {
  GROUP_ID,
  MANY_TABS,
  SHARED_STORE,
  TWO_TABS,
  setupAppleGlassFixture
} from './tab-bar-apple-glass-showcase.test-fixture'
import { FIXTURE_BOT_HOME_ID } from '../native-chat/native-chat-active-window-data'

const noop = (): void => {}

const DARK_BLUE_BACKDROP =
  'linear-gradient(105deg, #060911 0%, #0b1326 36%, #133b8c 68%, #091326 100%)'

export const plusButtonDarkGlassHover = defineFixture({
  width: 820,
  store: SHARED_STORE,
  setup: () => setupAppleGlassFixture('glass', false, 'light'),
  render: () => (
    <ConfirmationDialogProvider>
      <DndContext>
        <div className="relative overflow-hidden p-4" style={{ background: DARK_BLUE_BACKDROP }}>
          <div data-workspace-chrome="" className="relative">
            <div
              data-floating-right-sidebar-toggle=""
              className="absolute z-10 grid place-items-center"
            >
              <button
                type="button"
                data-dock-magnify-item=""
                aria-label="Toggle right sidebar"
                className="sidebar-toggle flex items-center justify-center"
              >
                <PanelRight className="size-4" />
              </button>
            </div>
            <div data-app-page-column="" className="min-w-0">
              <div className="group/tab-group relative flex min-w-0 flex-1 flex-col">
                <div
                  className="flex h-(--workspace-tab-row-height) shrink-0 items-stretch bg-tab-bar"
                  data-tab-group-strip-id={GROUP_ID}
                  data-whole-tab-dock=""
                >
                  <div className="@container/tab-strip flex min-w-0 flex-1 items-stretch pr-12">
                    <TabBar
                      tabs={[]}
                      agentSessionTabs={TWO_TABS}
                      tabBarOrder={TWO_TABS.map((t) => t.id)}
                      activeTabId={TWO_TABS[0]!.id}
                      groupActiveTabId={TWO_TABS[0]!.id}
                      activeTabType="agent-session"
                      worktreeId={FIXTURE_BOT_HOME_ID}
                      groupId={GROUP_ID}
                      expandedPaneByTabId={{}}
                      showAgentLaunchItems={false}
                      onActivate={noop}
                      onClose={noop}
                      onCloseOthers={noop}
                      onCloseToRight={noop}
                      onCloseToLeft={noop}
                      onNewTerminalTab={noop}
                      onNewBrowserTab={noop}
                      onSetCustomTitle={noop}
                      onSetTabColor={noop}
                      onTogglePaneExpand={noop}
                      onActivateAgentSession={noop}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </DndContext>
    </ConfirmationDialogProvider>
  ),
  interact: (frame) => {
    const plusBtn = frame.querySelector<HTMLButtonElement>('.tab-dock-plus-btn')
    plusBtn?.focus({ preventScroll: true })
  }
})

export const rightSidebarToggleHoverBounds = defineFixture({
  width: 520,
  store: SHARED_STORE,
  setup: () => setupAppleGlassFixture('glass'),
  render: () => (
    <div
      className="relative flex items-start justify-between gap-4 overflow-hidden p-4 [--app-header-height:36px]"
      style={{ background: DARK_BLUE_BACKDROP }}
    >
      {/* Floating top-right toggle (when right sidebar is closed) */}
      <div
        data-workspace-chrome=""
        className="relative h-[120px] w-[120px] shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-black/20"
      >
        <div
          data-floating-right-sidebar-toggle=""
          className="absolute z-10 grid place-items-center"
        >
          <button
            type="button"
            data-dock-magnify-item=""
            data-testid="floating-right-toggle-hover"
            aria-label="Toggle right sidebar"
            className="sidebar-toggle flex items-center justify-center"
          >
            <PanelRight className="size-4" />
          </button>
        </div>
      </div>

      {/* Open right sidebar header card (proving zero top/right overflow or flat clipping) */}
      <div
        data-right-sidebar-shell=""
        data-right-sidebar-open="true"
        className="flex h-[180px] flex-1 flex-col"
      >
        <div
          data-dock-magnify-strip=""
          className="right-sidebar-header-drag flex h-(--app-header-height) min-h-(--app-header-height) items-center justify-between gap-1 px-2"
        >
          <div className="flex items-center gap-1 text-xs">
            <button
              type="button"
              data-dock-magnify-item=""
              className="flex h-7 items-center gap-1 rounded-full bg-black/10 px-2.5 font-medium dark:bg-white/15"
            >
              <Home className="size-3.5" />
              <span>主页</span>
            </button>
            <button
              type="button"
              data-dock-magnify-item=""
              className="flex h-7 items-center gap-1 rounded-full px-2 text-muted-foreground"
            >
              <Plug className="size-3.5" />
              <span>连接器</span>
            </button>
            <button
              type="button"
              data-dock-magnify-item=""
              className="flex h-7 items-center gap-1 rounded-full px-2 text-muted-foreground"
            >
              <MessageSquare className="size-3.5" />
              <span>聊天</span>
            </button>
            <button
              type="button"
              data-dock-magnify-item=""
              className="flex h-7 items-center gap-1 rounded-full px-2 text-muted-foreground"
            >
              <FileText className="size-3.5" />
              <span>文件</span>
            </button>
          </div>
          <button
            type="button"
            data-dock-magnify-item=""
            data-testid="panel-right-toggle-hover"
            aria-label="Toggle right sidebar"
            className="sidebar-toggle flex shrink-0 items-center justify-center"
          >
            <PanelRight className="size-4" />
          </button>
        </div>
        <div className="flex flex-1 items-center px-3 text-xs text-muted-foreground">
          右侧边栏头部按钮在 hover 态下严格约束在圆角面板边界内，无越界裁切
        </div>
      </div>
    </div>
  ),
  interact: (frame) => {
    // Simulate peak dock proximity CSS variables + focus-visible state on both right-sidebar toggles.
    const panelBtn = frame.querySelector<HTMLButtonElement>(
      '[data-testid="panel-right-toggle-hover"]'
    )
    const floatBtn = frame.querySelector<HTMLButtonElement>(
      '[data-testid="floating-right-toggle-hover"]'
    )
    for (const btn of [panelBtn, floatBtn]) {
      if (!btn) {
        continue
      }
      btn.style.setProperty('--dock-scale', '1.52')
      btn.style.setProperty('--dock-lift', '-3px')
    }
    panelBtn?.focus({ preventScroll: true })
  }
})

export const tabBarCapsuleCrossingOverflowArrow = defineFixture({
  width: 460,
  store: {
    ...SHARED_STORE,
    unifiedTabsByWorktree: { [FIXTURE_BOT_HOME_ID]: MANY_TABS },
    groupsByWorktree: {
      [FIXTURE_BOT_HOME_ID]: [
        {
          id: GROUP_ID,
          worktreeId: FIXTURE_BOT_HOME_ID,
          activeTabId: MANY_TABS[0]!.id,
          tabOrder: MANY_TABS.map((t) => t.id)
        }
      ]
    }
  },
  setup: () => setupAppleGlassFixture('glass'),
  render: () => (
    <ConfirmationDialogProvider>
      <DndContext>
        <div
          className="relative overflow-hidden p-4"
          style={{
            background:
              'linear-gradient(105deg, #0b101b 0%, #14223b 42%, #1d57c9 72%, #0e7490 100%)'
          }}
        >
          <div data-workspace-chrome="" className="relative">
            <div data-app-page-column="" className="min-w-0">
              <div className="group/tab-group relative flex min-w-0 flex-1 flex-col">
                <div
                  className="flex h-(--workspace-tab-row-height) shrink-0 items-stretch bg-tab-bar"
                  data-tab-group-strip-id={GROUP_ID}
                  data-whole-tab-dock=""
                >
                  <div className="@container/tab-strip flex min-w-0 flex-1 items-stretch">
                    <TabBar
                      tabs={[]}
                      agentSessionTabs={MANY_TABS}
                      tabBarOrder={MANY_TABS.map((t) => t.id)}
                      activeTabId={MANY_TABS[0]!.id}
                      groupActiveTabId={MANY_TABS[0]!.id}
                      activeTabType="agent-session"
                      worktreeId={FIXTURE_BOT_HOME_ID}
                      groupId={GROUP_ID}
                      expandedPaneByTabId={{}}
                      showAgentLaunchItems={false}
                      onActivate={noop}
                      onClose={noop}
                      onCloseOthers={noop}
                      onCloseToRight={noop}
                      onCloseToLeft={noop}
                      onNewTerminalTab={noop}
                      onNewBrowserTab={noop}
                      onSetCustomTitle={noop}
                      onSetTabColor={noop}
                      onTogglePaneExpand={noop}
                      onActivateAgentSession={noop}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </DndContext>
    </ConfirmationDialogProvider>
  ),
  interact: async (frame) => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const track = frame.querySelector<HTMLElement>('[data-tab-pill-track]')
    const overflowStart = frame.querySelector<HTMLElement>('[data-tab-overflow-start]')
    const capsule = frame.querySelector<HTMLElement>('[data-tab-selection-capsule]')
    if (!track || !overflowStart || !capsule) {
      return
    }
    const trackRect = track.getBoundingClientRect()
    const arrowRect = overflowStart.getBoundingClientRect()
    const midWidth = 148
    const midLeft = arrowRect.left - trackRect.left + arrowRect.width / 2 - midWidth / 2
    capsule.style.width = `${midWidth}px`
    capsule.style.transform = `translateX(${midLeft.toFixed(1)}px)`
  }
})
