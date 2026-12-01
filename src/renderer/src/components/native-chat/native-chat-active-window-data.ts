import { mascotAvatar, type BotMascotId } from '../../../../shared/bot-avatar'
import type { Bot } from '../../../../shared/bot-types'
import type { Repo } from '../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../shared/worktree/types'
import type { NativeChatMessage } from '../../../../shared/native-chat/native-chat-types'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'

export type ActiveWindowMode = 'botHome' | 'worker' | 'project'

function makeBot(id: string, name: string, mascot: BotMascotId, sidebarOrder: number): Bot {
  return {
    id,
    name,
    hostId: 'local',
    folder: id,
    folderWorkspaceId: `fw-${id}`,
    agent: 'claude',
    avatar: mascotAvatar(mascot),
    paused: false,
    notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
    members: [],
    slack: null,
    linear: null,
    github: null,
    chatSessionId: `chat-${id}`,
    sidebarOrder,
    createdAt: 1,
    updatedAt: 1
  }
}

export const FIXTURE_BOTS: readonly Bot[] = [
  makeBot('atlas', '星图主控助手 · 桌面体验评审', 'K2', 0),
  makeBot('nova', '新星排版巡检与对比核验', 'D1', 1),
  makeBot('relay', '中继构建与发布守护', 'H1', 2)
]

export const FIXTURE_REPO: Repo = {
  id: 'repo-orca-ui',
  path: '/fictional/orca-studio-desktop',
  displayName: 'orca-studio-desktop',
  badgeColor: '#2563eb',
  addedAt: 1,
  kind: 'git',
  executionHostId: 'local'
}

export const FIXTURE_PROJECT_WORKTREE: Worktree = {
  ...makeWorktree({
    id: 'wt-trunk',
    repoId: FIXTURE_REPO.id,
    displayName: 'trunk',
    branch: 'trunk',
    path: '/fictional/orca-studio-desktop',
    isMainWorktree: true
  }),
  head: 'ae75eb3799d5'
}

export const FIXTURE_WORKER_WORKTREE: Worktree = {
  ...makeWorktree({
    id: 'wt-worker-polish',
    repoId: FIXTURE_REPO.id,
    displayName: 'chinese_typography_workspace_review',
    branch: 'feat/chinese-typography-craft',
    path: '/fictional/orca-studio-desktop/worktrees/chinese-typography',
    isMainWorktree: false
  }),
  head: '4b9c21d8a104'
}

export const FIXTURE_BOT_HOME_ID = 'folder:fw-atlas'
const START_TS = Date.parse('2026-11-30T18:10:00.000Z')

function toolStep(
  id: string,
  command: string,
  output: string,
  offsetMs: number,
  failed = false
): NativeChatMessage {
  const callId = `tc-${id}`
  return {
    id,
    role: 'assistant',
    source: 'transcript',
    timestamp: START_TS + offsetMs,
    blocks: [
      {
        type: 'tool-call',
        callId,
        name: 'Bash',
        input: { command },
        state: failed ? 'failed' : 'completed'
      },
      {
        type: 'tool-result',
        callId,
        output,
        ...(failed ? { isError: true } : {})
      }
    ]
  }
}

export function buildActiveWindowMessages(mode: ActiveWindowMode): NativeChatMessage[] {
  const isWorker = mode === 'worker'
  const intro: NativeChatMessage[] = isWorker
    ? [
        {
          id: 'handoff-1',
          role: 'user',
          source: 'transcript',
          timestamp: START_TS - 15_000,
          agentStart: true,
          from: {
            kind: 'agent',
            senders: [
              {
                party: {
                  address: 'orca_session_id:chat-atlas',
                  terminalHandle: null,
                  orcaSessionId: null
                },
                name: '星图主控助手 · 桌面体验评审',
                agent: 'claude',
                relation: 'coordinator',
                bot: true
              }
            ],
            orchestration: null
          },
          blocks: [
            {
              type: 'text',
              text: '交接任务：请在同一默认缩放下复核中文长文排版、图标视觉重量、侧栏长名称留白，并确认失败与待批准卡片直接可见。'
            }
          ]
        }
      ]
    : []

  return [
    ...intro,
    {
      id: 'u1',
      role: 'user',
      source: 'transcript',
      timestamp: START_TS,
      blocks: [
        {
          type: 'text',
          text:
            mode === 'project'
              ? '请基于日常版检视主分支项目会话的中文长文阅读舒适度，重点核对正文字号、行高、阅读列宽以及侧栏项目长名称的展示空间。'
              : '整体看下来字体和图标还是偏细小，长时间读中文长回复容易眼睛疲劳。请直接优化主聊天的中文排版、图标视觉重量以及左侧 Bots 与项目列表的层次。'
        }
      ]
    },
    toolStep('t1-1', 'pnpm exec oxlint src/renderer/src/components/native-chat', '0 errors', 4_000),
    toolStep('t1-2', 'rg --files src/renderer/src/components/sidebar', '24 files', 8_000),
    toolStep('t1-3', 'git diff --stat src/renderer/src/assets/main.css', '1 file changed', 12_000),
    {
      id: 'a1',
      role: 'assistant',
      source: 'transcript',
      timestamp: START_TS + 18_000,
      blocks: [
        {
          type: 'text',
          text: [
            '已完成首轮中文长文排版与桌面质感打磨，核心调整如下：',
            '',
            '### 1. 正文、行距与阅读宽度',
            '- 默认正文与输入框字号由 `13px` 提升至 **`16px`**，行高同步至 **`27px`（1.6875 倍）**，避免长时间阅读中文时字形发虚或行间过挤。',
            '- 默认舒适列宽收敛到 `44rem`（约 `704px`），每行约容纳 42–44 个汉字，视线折返到下一行更轻松，并收敛了段落间的大块空白。',
            '- 代码块与行内代码继续保留等宽字体并提升至 `14px`，同时完整尊重用户已保存的字号与缩放偏好。',
            '',
            '```ts',
            'export const DEFAULT_NATIVE_CHAT_FONT_SIZE = 16 // 27px line-height (1.6875x)',
            'export const DEFAULT_NATIVE_CHAT_CODE_FONT_SIZE = 14',
            '```'
          ].join('\n')
        }
      ]
    },
    {
      id: 'u2',
      role: 'user',
      source: 'transcript',
      timestamp: START_TS + 70_000,
      blocks: [
        {
          type: 'text',
          text: '顺便把左侧栏里重复的状态点和次要图标也收干净，同时保留原本的 Bot 头像和项目图标，确认深浅主题和窄窗都不会挤在一起。'
        }
      ]
    },
    toolStep(
      't2-1',
      'rg "data-reduce-effects" src/renderer/src/assets/main.css',
      '4 matches',
      74_000
    ),
    toolStep('t2-2', 'rg "prefers-contrast" src/renderer/src/assets/main.css', '2 matches', 78_000),
    toolStep('t2-3', 'pnpm tc:web', 'Typecheck passed', 82_000),
    {
      id: 'a2',
      role: 'assistant',
      source: 'transcript',
      timestamp: START_TS + 92_000,
      blocks: [
        {
          type: 'text',
          text: '左侧 Bots 与项目名称已提升至 `14px` 清晰层级，隐藏了无用的 `shell:` 命令片段与重复的正常状态绿点，次要折叠与操作按钮改为悬停或键盘聚焦显示，原始 Bot 头像与项目图标完整保留。主要可操作图标统一至 `18px` 搭配 `32px` 点击热区。'
        }
      ]
    },
    {
      id: 'u3',
      role: 'user',
      source: 'transcript',
      timestamp: START_TS + 140_000,
      blocks: [
        {
          type: 'text',
          text: isWorker
            ? '执行基线回归核验，若有失败命令或待批准操作必须继续在正文中直接醒目呈现。'
            : '最后确认普通过程依然收在顶栏单一活动入口中，正文阅读区保持干净利落。'
        }
      ]
    },
    toolStep(
      't3-1',
      'pnpm test src/renderer/src/components/native-chat/tools/runs',
      '5 passed',
      144_000
    ),
    toolStep('t3-2', 'git status --short', '18 files modified', 148_000),
    toolStep(
      't3-3',
      isWorker ? 'pnpm run verify:baseline-diff' : 'pnpm exec oxfmt --check src/renderer',
      isWorker
        ? 'Command exited with status 1: baseline snapshot mismatch on sidebar row height'
        : 'All matched files formatted cleanly',
      152_000,
      isWorker
    ),
    {
      id: 'a3',
      role: 'assistant',
      source: 'transcript',
      timestamp: START_TS + 162_000,
      blocks: [
        {
          type: 'text',
          text: isWorker
            ? '前两轮常规成功命令已按顺序收纳到右上角「活动」入口；当前轮次的失败命令继续以高对比警示块内联显示，下方待批准写入卡片与顶部 Bot 交接卡片均保持直接可操作。'
            : '所有常规已完成命令均按原始阅读顺序收纳到顶栏单一「活动」入口中，默认正文阅读区零过程噪音干扰，可随时点击或键盘展开回查完整命令输出。'
        }
      ]
    }
  ]
}
