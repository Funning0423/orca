import { stubBots } from '../../component-fixtures/fixture-bots'
import { useAppStore } from '@/store'
import { getDefaultSettings } from '../../../../shared/orca-profiles/constants'
import type { Tab } from '../../../../shared/workspace-layout/tab-groups/tab-types'
import type { NativeChatMessage } from '../../../../shared/native-chat/native-chat-types'
import { makeFolderWorkspace } from '@/store/folder-workspaces/folder-workspace.test-fixture'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import {
  FIXTURE_BOT_HOME_ID,
  FIXTURE_BOTS,
  FIXTURE_PROJECT_WORKTREE,
  FIXTURE_REPO,
  FIXTURE_WORKER_WORKTREE
} from '../native-chat/native-chat-active-window-data'

export const GROUP_ID = 'apple-glass-group'

function makeChatTab(
  id: string,
  label: string,
  sortOrder: number,
  isPinned = false
): Tab & { contentType: 'agent-session' } {
  return {
    id,
    entityId: `session-${id}`,
    worktreeId: FIXTURE_BOT_HOME_ID,
    executionHostId: 'local',
    groupId: GROUP_ID,
    contentType: 'agent-session',
    agentSessionAgent: sortOrder === 0 ? 'antigravity' : 'codex',
    label,
    customLabel: null,
    color: null,
    sortOrder,
    createdAt: sortOrder + 1,
    isPinned
  }
}

export const TWO_TABS = [
  makeChatTab('tab-home', '主聊天', 0, true),
  makeChatTab('tab-review', 'GPT: 请评审 Orca 主窗口的极简 macOS 设计', 1)
]

export const MANY_TABS = [
  makeChatTab('tab-home', '主聊天', 0, true),
  makeChatTab('tab-1', 'QuBuddy | 唱歌 11月数据核验', 1),
  makeChatTab('tab-2', '合思报销审批流', 2),
  makeChatTab('tab-3', 'QuBuddy | 平台 API 调试', 3),
  makeChatTab('tab-4', '兴趣岛管理系统', 4),
  makeChatTab('tab-5', 'OpenMenuBar — 液态玻璃规范', 5)
]

const SAMPLE_ATTACHMENT_PATH =
  '/tmp/agent-session-attachments/11111111-1111-1111-1111-111111111111/WindowServer-2026-12-07-Translation-Crash.ips'

export const CHAT_MESSAGES: NativeChatMessage[] = [
  {
    id: 'msg-u1',
    role: 'user',
    source: 'transcript',
    timestamp: Date.parse('2026-12-07T18:30:00.000Z'),
    blocks: [
      {
        type: 'text',
        text: `@${SAMPLE_ATTACHMENT_PATH}\n\n排查并修复这个问题`
      }
    ]
  },
  {
    id: 'msg-a1',
    role: 'assistant',
    source: 'transcript',
    timestamp: Date.parse('2026-12-07T18:34:14.000Z'),
    blocks: [
      {
        type: 'text',
        text: [
          '已定位到顶部 Tab 栏、左侧边栏背板与聊天气泡的核心视觉问题，并按 Apple macOS Tahoe 液态玻璃规范完成统一重构：',
          '',
          '- **顶部 Tab 栏**：改为 `fit-content` 内容包裹玻璃胶囊轨道 + 纯白/提亮浮起选中胶囊 + 未选中项短竖线分隔 + 独立圆形玻璃 `+` 按钮。',
          '- **左侧边栏**：有内容的搜索框、Bots/项目模块与底部 4 枚圆形按钮均具备高辨识度磨砂背板，底部空白区保持完全通透无底色。',
          '',
          '```bash',
          'chmod +x script.sh',
          './script.sh --verify-glass',
          '```'
        ].join('\n')
      }
    ]
  },
  {
    id: 'msg-u2',
    role: 'user',
    source: 'transcript',
    timestamp: Date.parse('2026-12-07T18:36:00.000Z'),
    blocks: [
      {
        type: 'text',
        text: '把顶部标签关闭按钮 × 的 hover 展开与收缩动效也 1:1 对齐 OpenMenuBar。'
      }
    ]
  },
  {
    id: 'msg-a2',
    role: 'assistant',
    source: 'transcript',
    timestamp: Date.parse('2026-12-07T18:36:40.000Z'),
    blocks: [
      {
        type: 'text',
        text: '已 1:1 复刻 `hoverExpansion = +22px`（`300ms ease-in-out`）与 `scaleX(0.05 → 1)` 居中展开（`220ms ease-in-out`），悬停时文字零抖动，并移除玻璃态下阻断过渡的规则。'
      }
    ]
  }
]

export function setupAppleGlassFixture(
  liquidGlass: 'glass' | 'solid',
  reduceEffects = false,
  tabsInk?: 'dark' | 'light'
): void {
  document.documentElement.toggleAttribute('data-reduce-effects', reduceEffects)
  document.documentElement.dataset.liquidGlassBackground = liquidGlass
  if (tabsInk) {
    document.documentElement.dataset.liquidGlassWindowInk = tabsInk
  } else {
    delete document.documentElement.dataset.liquidGlassWindowInk
  }
  useAppStore.setState((state) => ({
    settings: {
      ...getDefaultSettings('/fictional/home'),
      ...state.settings,
      liquidGlassBackground: liquidGlass === 'glass',
      experimentalAppRail: true
    }
  }))
  stubBots([...FIXTURE_BOTS])
}

export const SHARED_STORE = {
  activeView: 'terminal' as const,
  sidebarOpen: true,
  sidebarWidth: 276,
  statusBarVisible: true,
  workspaceSessionReady: true,
  activeWorktreeId: FIXTURE_BOT_HOME_ID,
  activeWorkspaceKey: folderWorkspaceKey('fw-atlas'),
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
  unifiedTabsByWorktree: { [FIXTURE_BOT_HOME_ID]: TWO_TABS },
  groupsByWorktree: {
    [FIXTURE_BOT_HOME_ID]: [
      {
        id: GROUP_ID,
        worktreeId: FIXTURE_BOT_HOME_ID,
        activeTabId: TWO_TABS[0]!.id,
        tabOrder: TWO_TABS.map((t) => t.id)
      }
    ]
  },
  activeGroupIdByWorktree: { [FIXTURE_BOT_HOME_ID]: GROUP_ID },
  layoutByWorktree: { [FIXTURE_BOT_HOME_ID]: { type: 'leaf' as const, groupId: GROUP_ID } }
}
