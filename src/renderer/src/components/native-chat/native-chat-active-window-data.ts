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
  makeBot('atlas', 'Atlas Assistant', 'K2', 0),
  makeBot('nova', 'Nova Reviewer', 'D1', 1),
  makeBot('relay', 'Relay Builder', 'H1', 2)
]

export const FIXTURE_REPO: Repo = {
  id: 'repo-orca-ui',
  path: '/fictional/orca-ui',
  displayName: 'orca-ui',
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
    path: '/fictional/orca-ui',
    isMainWorktree: true
  }),
  head: '7e3936e37ef2'
}

export const FIXTURE_WORKER_WORKTREE: Worktree = {
  ...makeWorktree({
    id: 'wt-worker-polish',
    repoId: FIXTURE_REPO.id,
    displayName: 'centered-chat-worker',
    branch: 'feat/centered-stage',
    path: '/fictional/orca-ui/worktrees/centered-chat-worker',
    isMainWorktree: false
  }),
  head: '4b9c21d8a104'
}

export const FIXTURE_BOT_HOME_ID = 'folder:fw-atlas'
const START_TS = Date.parse('2026-11-30T18:10:00.000Z')

export function buildActiveWindowMessages(mode: ActiveWindowMode): NativeChatMessage[] {
  const toolFailed = mode === 'worker'
  return [
    {
      id: 'u1',
      role: 'user',
      source: 'transcript',
      timestamp: START_TS,
      blocks: [
        {
          type: 'text',
          text:
            mode === 'worker'
              ? 'Audit the centered transcript spacing and verify every relocated toolbar entry.'
              : 'Review the left navigation blend and make sure the active chat feels calm and centered.'
        }
      ]
    },
    {
      id: 'a1',
      role: 'assistant',
      source: 'transcript',
      timestamp: START_TS + 18_000,
      blocks: [
        {
          type: 'tool-call',
          callId: 'tc-1',
          name: 'Bash',
          input: { command: 'pnpm exec oxlint src/renderer/src/components/native-chat' },
          state: 'completed'
        },
        {
          type: 'tool-result',
          callId: 'tc-1',
          output: '0 warnings, 0 errors'
        },
        {
          type: 'tool-call',
          callId: 'tc-2',
          name: 'Read',
          input: { file_path: 'src/renderer/src/assets/main.css' },
          state: 'completed'
        },
        {
          type: 'tool-result',
          callId: 'tc-2',
          output: 'ok'
        },
        {
          type: 'tool-call',
          callId: 'tc-3',
          name: 'Bash',
          input: { command: 'git diff --stat' },
          state: toolFailed ? 'failed' : 'completed'
        },
        {
          type: 'tool-result',
          callId: 'tc-3',
          isError: toolFailed,
          output: toolFailed
            ? 'Command exited with status 1: missing snapshot baseline'
            : '12 files changed'
        },
        {
          type: 'text',
          text:
            mode === 'worker'
              ? 'I collapsed the vertical rail and bottom status strip into the sidebar footer. One command failed during baseline comparison; see the highlighted failure summary above.'
              : 'The left sidebar now blends quietly into the app surface, single-tab borders are removed, and the right-edge ticks, quota strip, and branch bar live in on-demand menus.'
        }
      ]
    },
    {
      id: 'u2',
      role: 'user',
      source: 'transcript',
      timestamp: START_TS + 90_000,
      blocks: [{ type: 'text', text: 'Check reduced transparency and contrast edges too.' }]
    },
    {
      id: 'a2',
      role: 'assistant',
      source: 'transcript',
      timestamp: START_TS + 115_000,
      blocks: [
        {
          type: 'text',
          text: 'Verified both light and dark modes, plus solid surfaces under reduced transparency and stronger outlines under increased contrast.'
        }
      ]
    },
    {
      id: 'u3',
      role: 'user',
      source: 'transcript',
      timestamp: START_TS + 160_000,
      blocks: [{ type: 'text', text: 'Ready for the final visual verification pass?' }]
    }
  ]
}
