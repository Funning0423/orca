import type { Bot } from '../../../../shared/bot-types'
import type { BotChatTree } from '../bots/use-bot-chat-tree'
import { Folder, Home, MessageSquare, Plug, Send } from 'lucide-react'
import { AppShellLeftColumn } from '@/app-shell/chrome/AppShellLeftColumn'
import { TitlebarLeftControls } from '@/app-shell/chrome/TitlebarLeftControls'
import { useAppChromeLayout } from '@/app-shell/chrome/use-app-chrome-layout'
import { SidebarToggleIcon } from '@/components/icons/SidebarToggleIcon'
import { AppRail } from '../app-rail/AppRail'
import { SidebarBotsSection } from '../bots/SidebarBotsSection'
import { SidebarBotsSplit, SidebarProjectsListSlot } from '../sidebar/SidebarBotsSplit'
import { SidebarContentViewport } from '../sidebar/SidebarContentViewport'
import SidebarHeader from '../sidebar/chrome/SidebarHeader'
import SidebarNav from '../sidebar/chrome/SidebarNav'
import SidebarToolbar from '../sidebar/chrome/SidebarToolbar'
import WorktreeCard from '../sidebar/workspace-card/surface/WorktreeCard'
import { RepoMark } from '../repo/RepoMark'
import NewExternalWorktreesInboxLine from '../sidebar/worktree-list/listing/NewExternalWorktreesInboxLine'
import { getWorktreeCardContentIndent } from '../sidebar/worktree-list/rows/indentation'
import {
  FIXTURE_PROJECT_WORKTREE,
  FIXTURE_REPO,
  FIXTURE_WORKER_WORKTREE
} from '../native-chat/native-chat-active-window-data'
import { CHAT_MESSAGES, setupAppleGlassFixture } from './tab-bar-apple-glass-showcase.test-fixture'

const noop = (): void => {}
const GROUPED_INDENT = getWorktreeCardContentIndent({
  isGrouped: true,
  groupDepth: 0,
  lineageDepth: 0
})

export const TEN_FIX_SESSION = {
  agent: 'claude' as const,
  sessionId: 'session-ten-fix',
  status: 'ready' as const,
  readPhase: 'ready' as const,
  messages: CHAT_MESSAGES,
  hasMore: false,
  loadingEarlier: false,
  olderHistoryGeneration: 0,
  loadEarlier: async () => 'applied' as const
}

export const BUBBLE_VERIFY_SESSION = {
  ...TEN_FIX_SESSION,
  sessionId: 'session-bubble-verify',
  messages: [
    {
      id: 'u1',
      role: 'user' as const,
      source: 'transcript' as const,
      timestamp: 1796724000000,
      blocks: [{ type: 'text' as const, text: '继续' }]
    },
    {
      id: 'u2',
      role: 'user' as const,
      source: 'transcript' as const,
      timestamp: 1796724060000,
      blocks: [
        {
          type: 'text' as const,
          text: 'Continue where you left off. Retry with the same models you were using, including for subagents.'
        }
      ]
    },
    {
      id: 'a1',
      role: 'assistant' as const,
      source: 'transcript' as const,
      timestamp: 1796724120000,
      blocks: [
        {
          type: 'text' as const,
          text: '已修复用户与助手气泡的首尾段落外边距，确保单行与多行文本在气泡内严格垂直居中：\n\n- 清除 `.native-chat-markdown > p:last-child` 残留的 `0.65em` 底部外边距\n- 同步清除列表末项 `<p>` 与标题/代码块首尾多余外边距'
        }
      ]
    }
  ]
}

export function setupTenFixGlass(
  opts: Record<
    'headerInk' | 'searchInk' | 'sidebarInk' | 'footerInk' | 'tabsInk',
    'light' | 'dark' | undefined
  >
): void {
  setupAppleGlassFixture('glass')
  const root = document.documentElement
  const attrs: [string, string | undefined][] = [
    ['data-liquid-glass-header-ink', opts.headerInk],
    ['data-liquid-glass-search-ink', opts.searchInk],
    ['data-liquid-glass-sidebar-ink', opts.sidebarInk],
    ['data-liquid-glass-footer-ink', opts.footerInk],
    ['data-liquid-glass-tabs-ink', opts.tabsInk]
  ]
  for (const [k, v] of attrs) {
    if (v) {
      root.setAttribute(k, v)
    } else {
      root.removeAttribute(k)
    }
  }
}

export function LeftColumnShowcase({
  width = 256,
  stickyActive = false
}: {
  width?: number
  stickyActive?: boolean
}) {
  const layout = useAppChromeLayout()
  const sidebarList = (
    <div
      data-sidebar-content-shell=""
      data-sidebar-open="true"
      className="relative flex h-full min-h-0 flex-col overflow-hidden bg-worktree-sidebar text-worktree-sidebar-foreground"
      style={{ width }}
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
              <div className="relative flex flex-col gap-0.5 pb-2">
                <div
                  data-repo-header-id="repo-sticky-demo"
                  data-worktree-sticky-header-active={stickyActive ? '' : undefined}
                  className="sticky top-0 z-10 flex h-8 items-center gap-2 pr-2 text-[13px] font-medium"
                  style={{ paddingLeft: 10 }}
                >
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
                  hideRepoBadge
                  isActive
                  isActiveSurface
                  flushSurface
                  contentIndent={GROUPED_INDENT}
                />
                <WorktreeCard
                  worktree={FIXTURE_WORKER_WORKTREE}
                  repo={FIXTURE_REPO}
                  hideRepoBadge
                  isActive={false}
                  isActiveSurface={false}
                  flushSurface
                  contentIndent={GROUPED_INDENT}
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

export function RightSidebarShowcase() {
  const navItems = [
    { id: 'bot-home', label: '主页', Icon: Home, active: false },
    { id: 'connectors', label: '连接器', Icon: Plug, active: false },
    { id: 'bot-chats', label: '聊天', Icon: MessageSquare, active: true },
    { id: 'files', label: '文件', Icon: Folder, active: false }
  ]
  return (
    <div
      data-right-sidebar-container=""
      data-right-sidebar-open="true"
      className="relative flex w-[300px] shrink-0 flex-row overflow-hidden"
    >
      <div
        data-right-sidebar-shell=""
        data-right-sidebar-open="true"
        data-right-sidebar-panel=""
        className="flex min-w-0 flex-1 flex-col overflow-hidden bg-sidebar"
      >
        <div className="right-sidebar-header-drag right-sidebar-header-inset flex h-(--app-header-height) min-h-(--app-header-height) items-center justify-between overflow-hidden">
          <div data-right-sidebar-pill-track="" className="flex min-w-0 shrink items-center gap-1">
            {navItems.map(({ id, label, Icon, active }) => (
              <button
                key={id}
                type="button"
                data-activity-item-id={id}
                aria-current={active ? 'page' : undefined}
                className="flex h-7 items-center gap-1.5 px-2 text-xs font-medium"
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
        <div
          data-right-sidebar-body-card=""
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div
            data-bot-item-header=""
            data-scrolled-under=""
            className="border-b border-border/50 px-3 py-2.5 text-xs font-semibold"
          >
            #7 统一三栏液态玻璃与底线齐平
          </div>
          <div className="flex flex-1 flex-col gap-2 overflow-hidden p-3 text-xs text-muted-foreground">
            <div className="rounded-xl border border-border/50 bg-background/60 p-2.5">
              顶部三栏通透，胶囊轨与卡片顶边 0px 齐平。
            </div>
            <div className="rounded-xl border border-border/50 bg-background/60 p-2.5">
              全局 Surface + Ink 原子绑定，暗壁纸绝不白底白字。
            </div>
          </div>
          <div
            data-right-comment-box=""
            className="mx-3 mb-3 mt-2 flex shrink-0 flex-col gap-2 rounded-xl border border-chat-composer-border bg-chat-composer-surface p-2.5 shadow-xs"
          >
            <div className="text-xs text-muted-foreground">添加评论...</div>
            <div className="flex items-center justify-between">
              <span className="flex size-6 items-center justify-center rounded-full bg-foreground/8 text-xs">
                +
              </span>
              <span className="flex size-6 items-center justify-center rounded-full bg-foreground/10">
                <Send className="size-3" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export const VERIFY_BOT: Bot = {
  id: 'bot-gemini',
  name: 'Gemini',
  hostId: 'local',
  folder: 'bot-gemini',
  folderWorkspaceId: 'bot-home-gemini',
  agent: 'antigravity',
  avatar: null,
  paused: false,
  notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
  members: [],
  slack: null,
  linear: null,
  github: null,
  chatSessionId: 'chat-home',
  createdAt: 1796700000000,
  updatedAt: 1796728000000
}

const EMPTY_CHAT_COUNTS = {
  closed: false,
  tab: true,
  running: [],
  runningTotal: 0,
  finished: [],
  finishedTotal: 0,
  failedTotal: 0
}

export const VERIFY_CHAT_TREE: BotChatTree = {
  state: 'ready',
  chats: [
    {
      ...EMPTY_CHAT_COUNTS,
      chatId: 'chat-home',
      title: 'Gemini',
      origin: 'home',
      live: 'idle',
      unread: false,
      lastActiveAt: 1796728000000
    },
    {
      ...EMPTY_CHAT_COUNTS,
      chatId: 'chat-side-idle',
      title: 'GPT: 请评审 Orca 主窗口玻璃与对齐细节',
      origin: 'side',
      live: 'idle',
      unread: false,
      lastActiveAt: 1796727500000
    },
    {
      ...EMPTY_CHAT_COUNTS,
      chatId: 'chat-side-replying',
      title: '排查吸顶分组与侧栏动画掉帧',
      origin: 'side',
      live: 'replying',
      unread: false,
      lastActiveAt: 1796727800000
    }
  ],
  workspaceChats: { [FIXTURE_WORKER_WORKTREE.id]: 'chat-home' },
  loadMore: noop,
  refreshFailed: false,
  landed: true,
  changeUnread: false,
  retry: noop
}
