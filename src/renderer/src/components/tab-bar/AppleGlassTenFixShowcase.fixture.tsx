import { DndContext } from '@dnd-kit/core'
import { GitBranch } from 'lucide-react'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { ConfirmationDialogProvider } from '../dismiss/confirmation/confirmation-dialog'
import TabBar from './TabBar'
import { NativeChatMessageList } from '../native-chat/NativeChatMessageList'
import { nativeChatAppearanceStyle } from '../native-chat/appearance/native-chat-appearance-style'
import { FIXTURE_BOT_HOME_ID } from '../native-chat/native-chat-active-window-data'
import { GROUP_ID, SHARED_STORE, TWO_TABS } from './tab-bar-apple-glass-showcase.test-fixture'
import {
  BUBBLE_VERIFY_SESSION,
  LeftColumnShowcase,
  RightSidebarShowcase,
  TEN_FIX_SESSION,
  setupTenFixGlass
} from './apple-glass-ten-fix-scenes.test-fixture'

const noop = (): void => {}

function ThreeColumnWindow({
  backdrop,
  sidebarWidth = 256,
  stickyActive = false
}: {
  backdrop: string
  sidebarWidth?: number
  stickyActive?: boolean
}) {
  return (
    <ConfirmationDialogProvider>
      <DndContext>
        <div className="overflow-hidden p-4" style={{ background: backdrop }}>
          <div className="flex h-[760px] w-full flex-row overflow-hidden rounded-2xl text-foreground shadow-[0_24px_60px_-18px_rgb(0_0_0/0.32)]">
            <LeftColumnShowcase width={sidebarWidth} stickyActive={stickyActive} />
            <div
              data-workspace-shell-content=""
              data-workspace-chrome=""
              className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
            >
              <div data-app-page-column="" className="flex min-h-0 min-w-0 flex-1 flex-col">
                <div
                  data-workspace-sidebar-seam=""
                  className="flex min-h-0 min-w-0 flex-1 flex-col"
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
                      data-native-chat-root="true"
                      className="native-chat-appearance relative flex min-h-0 flex-1 flex-col overflow-hidden bg-chat-canvas"
                      style={nativeChatAppearanceStyle({})}
                    >
                      <div className="min-h-0 flex-1 overflow-hidden">
                        <NativeChatMessageList
                          session={TEN_FIX_SESSION}
                          isWorking={false}
                          expandSignal={false}
                          structuredAttachments
                        />
                      </div>
                      <div className="native-chat-composer-gutter px-4 pt-1.5 pb-3">
                        <div
                          data-native-chat-dock-pinned=""
                          className="native-chat-composer-floating rounded-[22px] border border-chat-composer-border bg-chat-composer-surface px-3 pt-2.5 pb-2"
                        >
                          <div className="min-h-10 px-1.5 text-sm text-chat-foreground-faint">
                            随心输入，@ 提及 bots 或文件，/ 使用命令
                          </div>
                          <div className="flex items-center justify-between pt-1">
                            <div className="flex items-center gap-1.5">
                              <span className="flex size-7 items-center justify-center rounded-full bg-foreground/8 text-xs">
                                +
                              </span>
                              <span className="flex h-7 items-center gap-1 rounded-full bg-foreground/8 px-2.5 text-2xs">
                                <GitBranch className="size-3" />
                                Google 账户 ▾
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="flex h-7 items-center rounded-full bg-foreground/8 px-2.5 text-xs">
                                Gemini 4 Neon XHigh ▾
                              </span>
                              <span className="flex size-7 items-center justify-center rounded-full bg-foreground text-background">
                                ↑
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <RightSidebarShowcase />
          </div>
        </div>
      </DndContext>
    </ConfirmationDialogProvider>
  )
}

export const sceneADarkWallpaperLightTheme = defineFixture({
  width: 1320,
  store: SHARED_STORE,
  setup: () =>
    setupTenFixGlass({
      headerInk: 'light',
      searchInk: 'light',
      sidebarInk: 'light',
      footerInk: 'light',
      tabsInk: 'light'
    }),
  render: () => (
    <ThreeColumnWindow
      backdrop="linear-gradient(135deg, #0b0e18 0%, #151c2e 45%, #1e2942 75%, #0c101b 100%)"
      stickyActive
    />
  )
})

export const sceneBMixedInkAndStickyAlignment = defineFixture({
  width: 1320,
  store: SHARED_STORE,
  setup: () =>
    setupTenFixGlass({
      headerInk: 'dark',
      searchInk: 'dark',
      sidebarInk: 'light',
      footerInk: 'dark',
      tabsInk: 'dark'
    }),
  render: () => (
    <ThreeColumnWindow
      backdrop="linear-gradient(180deg, #e8edf5 0%, #171c28 35%, #121620 78%, #eef2f7 100%)"
      stickyActive
    />
  )
})

export const sceneCDraggedWideSidebar = defineFixture({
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
  render: () => (
    <ThreeColumnWindow
      backdrop="linear-gradient(135deg, #dbe4f3 0%, #cfd9ea 50%, #e7edf7 100%)"
      sidebarWidth={320}
    />
  )
})

export const sceneDChatBubblesCentered = defineFixture({
  width: 780,
  store: SHARED_STORE,
  setup: () =>
    setupTenFixGlass({
      headerInk: undefined,
      searchInk: undefined,
      sidebarInk: undefined,
      footerInk: undefined,
      tabsInk: undefined
    }),
  render: () => (
    <ConfirmationDialogProvider>
      <div
        data-workspace-chrome=""
        className="overflow-hidden p-4"
        style={{ background: 'linear-gradient(135deg, #e8eef7 0%, #d8e1f0 100%)' }}
      >
        <div
          data-chat-tab-body=""
          data-native-chat-root="true"
          className="native-chat-appearance flex h-[480px] flex-col overflow-hidden rounded-2xl bg-chat-canvas"
          style={nativeChatAppearanceStyle({})}
        >
          <NativeChatMessageList
            session={BUBBLE_VERIFY_SESSION}
            isWorking={false}
            expandSignal={false}
            structuredAttachments
          />
        </div>
      </div>
    </ConfirmationDialogProvider>
  )
})
