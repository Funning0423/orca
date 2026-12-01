import { isNativeChatOrcaCard } from '../../../../../../shared/native-chat/native-chat-orca-card'
import type { NativeChatLiveLine } from '../../../../../../shared/native-chat/transcript/row-content/native-chat-live-line'
import { nativeChatWorkRunEntries } from '../../../../../../shared/native-chat/transcript/folding/native-chat-work-run'
import { NATIVE_CHAT_COMMAND_ACTIVITY } from '../../../../../../shared/native-chat/transcript/turns/native-chat-turn-activity'
import { isCommandToolName } from '../../../../../../shared/native-chat/tools/native-chat-tool-activity'
import { nativeChatToolRunHeader } from '../../../../../../shared/native-chat/tools/native-chat-tool-run-header'
import type { NativeChatTranscriptSlot } from './native-chat-transcript-slots'

/** The visible tool row owns the matching status and its live announcement. */
export function nativeChatTailAfterTools(
  line: NativeChatLiveLine | null,
  slots: readonly NativeChatTranscriptSlot[],
  toolCallId?: string
): NativeChatLiveLine | null {
  if (!line || line.stopping) {
    return line
  }
  const genericWork = line.activityText === null && !line.thinking && line.reasoning === null
  if (!genericWork && line.activityText !== NATIVE_CHAT_COMMAND_ACTIVITY) {
    return line
  }
  const represented = slots.some((slot) => {
    if (
      slot.kind !== 'message' ||
      !slot.drawsMessage ||
      !slot.activeTurnIsWorking ||
      slot.receipt !== undefined ||
      isNativeChatOrcaCard(slot.message)
    ) {
      return false
    }
    const blocks = slot.workRun
      ? nativeChatWorkRunEntries(slot.workRun).blocks
      : slot.message.blocks
    const header = nativeChatToolRunHeader(blocks, {
      activeTurnIsWorking: true,
      trailing: slot.trailingRun
    })
    return (
      header.live &&
      header.work.some(
        (block) =>
          block.type === 'tool-call' &&
          (genericWork ||
            (isCommandToolName(block.name) &&
              (toolCallId ? block.callId === toolCallId : block.state === 'running')))
      )
    )
  })
  if (!represented) {
    return line
  }
  // A thinking disclosure has hidden its source row, so keep it accessible.
  return line.reasoning ? { ...line, activityText: null } : null
}
