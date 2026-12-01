import { memo, useCallback } from 'react'
import type { RuntimeFileOperationArgs } from '@/runtime/files/runtime-file-client-types'
import type { NativeChatTaskListPredecessors } from '../../../../../shared/native-chat/input/task-lists/native-chat-task-list-history'
import { NativeChatSessionActivityButton } from '../tools/runs/NativeChatSessionActivityButton'
import type { NativeChatSessionActivityResult } from '../tools/runs/native-chat-session-activity'
import { NativeChatTurnOutlineButton } from './rail/NativeChatTurnOutlineButton'
import type { NativeChatMessageRailState } from './rail/use-native-chat-message-rail'
import type { NativeChatRailItem } from './rail/native-chat-message-rail-items'
import { NativeChatNewRowsAnnouncement } from './new-rows/NativeChatNewRowsMarker'

/** Transcript-level floating and header-portaled overlays (activity, turn outline, new-row SR status). */
export const NativeChatTranscriptOverlays = memo(function NativeChatTranscriptOverlays({
  sessionKey,
  activity,
  taskListPredecessors,
  runtimeContext,
  rail,
  onSelectRailItem,
  newRowsMarked,
  activityHistory,
  isVisible
}: {
  sessionKey: string | null | undefined
  activity: NativeChatSessionActivityResult
  taskListPredecessors: ReadonlyMap<string, NativeChatTaskListPredecessors>
  runtimeContext?: RuntimeFileOperationArgs | null
  rail: NativeChatMessageRailState
  onSelectRailItem: (item: NativeChatRailItem) => void
  newRowsMarked: boolean
  activityHistory?: { load: () => void; loading: boolean; failed: boolean }
  isVisible: boolean
}): React.JSX.Element {
  const selectActivityTurn = useCallback(
    (messageId: string) => {
      const item =
        rail.loadedItems.find((candidate) => candidate.id === messageId) ??
        rail.items.find((candidate) => candidate.id === messageId)
      if (item) {
        onSelectRailItem(item)
      }
    },
    [onSelectRailItem, rail.items, rail.loadedItems]
  )

  return (
    <>
      <NativeChatSessionActivityButton
        key={`activity:${sessionKey ?? ''}`}
        activity={activity}
        taskListPredecessors={taskListPredecessors}
        runtimeContext={runtimeContext}
        onJumpToTurn={selectActivityTurn}
        history={activityHistory}
        listEnabled={isVisible}
      />
      <NativeChatTurnOutlineButton
        key={sessionKey}
        rail={rail}
        onSelect={onSelectRailItem}
        listEnabled={isVisible}
      />
      <NativeChatNewRowsAnnouncement marked={newRowsMarked} />
    </>
  )
})
