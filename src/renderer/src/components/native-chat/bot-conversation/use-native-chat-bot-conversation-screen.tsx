import { useAppStore } from '@/store'
import { getRuntimeTargetHostId } from '@/runtime/rpc/targets/runtime-client-target'
import { getWorktreeOnHostFromState } from '@/store/workspaces/selection/worktree-on-host-selector'
import type { NativeChatMessage } from '../../../../../shared/native-chat/native-chat-types'
import type { NativeChatStructuredViewProps } from '../native-chat-view-types'
import type { NativeChatTimedRow } from '../conversation/slots/native-chat-timed-rows'
import type { NativeChatViewState } from '../session/status/native-chat-view-state'
import { useNativeChatBotConversation } from './use-native-chat-bot-conversation'
import {
  NativeChatBotConversationHistory,
  useNativeChatBotConversationRows
} from './NativeChatBotConversation'

export function useNativeChatBotConversationScreen(
  pane: Pick<NativeChatStructuredViewProps, 'sessionId' | 'target' | 'tabId' | 'isVisible'>,
  ownerWorktreeId: string | null,
  enabled: boolean,
  messages: readonly NativeChatMessage[]
) {
  const feed = useNativeChatBotConversation(pane.target, pane.sessionId, pane.isVisible && enabled)
  const rows = useNativeChatBotConversationRows(feed.events, messages, pane.target)
  const title = useAppStore((state) => {
    const tab =
      ownerWorktreeId &&
      state.unifiedTabsByWorktree[ownerWorktreeId]?.find((entry) => entry.id === pane.tabId)
    return tab ? tab.customLabel || tab.generatedLabel || tab.label : undefined
  })
  const worktree = useAppStore((state) =>
    feed.events.length && ownerWorktreeId
      ? getWorktreeOnHostFromState(state, ownerWorktreeId, getRuntimeTargetHostId(pane.target))
      : undefined
  )
  const repo = useAppStore((state) =>
    worktree ? state.repos.find((entry) => entry.id === worktree.repoId) : undefined
  )
  const header = (
    <NativeChatBotConversationHistory
      feed={feed}
      title={title}
      repo={repo}
      branch={worktree?.branch}
    />
  )
  return {
    view: (nativeView: NativeChatViewState, isWorking: boolean): NativeChatViewState =>
      nativeView.kind !== 'error' && feed.events.length ? { kind: 'ready', isWorking } : nativeView,
    fallback: feed.failed ? (
      <div className="mx-auto w-full max-w-(--chat-content-max-width) px-4 pb-2">{header}</div>
    ) : null,
    transcript: (timedRows: readonly NativeChatTimedRow[]) => ({
      collaborationHeader: header,
      timedRows: rows.length ? [...timedRows, ...rows] : timedRows
    })
  }
}
