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
  FIXTURE_BOT_HOME_ID,
  FIXTURE_BOTS,
  FIXTURE_PROJECT_WORKTREE,
  FIXTURE_REPO,
  FIXTURE_WORKER_WORKTREE,
  type ActiveWindowMode
} from './native-chat-active-window-data'
import { ActiveWindowScene } from './native-chat-active-window-scene.test-fixture'

const FICTIONAL_COLOR_BLOCK_BACKDROP = [
  'radial-gradient(circle at 10% 16%, #38bdf8 0%, transparent 36%)',
  'radial-gradient(circle at 22% 54%, #f43f5e 0%, transparent 34%)',
  'radial-gradient(circle at 14% 88%, #f59e0b 0%, transparent 36%)',
  'radial-gradient(circle at 58% 22%, #a855f7 0%, transparent 38%)',
  'radial-gradient(circle at 86% 74%, #10b981 0%, transparent 40%)',
  'linear-gradient(125deg, #1d4ed8 0%, #6d28d9 44%, #0f766e 100%)'
].join(', ')

export function createActiveWindowFixture(
  mode: ActiveWindowMode,
  options: {
    width?: number
    fontSize?: number
    codeFontSize?: number
    draft?: string
    reduceEffects?: boolean
    liquidGlass?: 'glass' | 'solid'
    backdrop?: boolean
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
      if (options.liquidGlass) {
        document.documentElement.dataset.liquidGlassBackground = options.liquidGlass
      } else {
        delete document.documentElement.dataset.liquidGlassBackground
      }
      useAppStore.setState((state) => ({
        settings: {
          ...getDefaultSettings('/fictional/home'),
          ...state.settings,
          liquidGlassBackground: options.liquidGlass !== 'solid',
          experimentalAppRail: true,
          machineName: 'Fictional-Studio-Mac'
        }
      }))
      stubBots([...FIXTURE_BOTS])
    },
    render: () => {
      const scene = (
        <ActiveWindowScene
          mode={mode}
          tab={tab}
          fontSize={options.fontSize}
          codeFontSize={options.codeFontSize}
          draft={options.draft}
        />
      )
      if (!options.backdrop) {
        return scene
      }
      return (
        <div
          data-fictional-glass-backdrop=""
          className="relative overflow-hidden p-5"
          style={{ background: FICTIONAL_COLOR_BLOCK_BACKDROP }}
        >
          {scene}
        </div>
      )
    },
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
