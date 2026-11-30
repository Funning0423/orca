import { BotConversationReadParams } from '../../../../../shared/orchestration/mailbox/bot-conversation-events'
import { isBotGroupMemberSession } from '../../../../../shared/bots/bot-group'
import { canonicalOrcaSessionId } from '../../../orchestration/addressing/session-lineage/canonical-orca-session-id'
import {
  clearedInto,
  conversationRecordReader
} from '../../../orchestration/addressing/session-lineage/structured-session-lineage'
import { readBotConversationEvents } from '../../../orchestration/mailbox/bot-conversation-read'
import { OrchestrationError } from '../../../orchestration/orchestration-error'
import { clientReadsStructuredSessionAgent } from '../structured-sessions/structured-agent-session-policy'
import { defineOrchestrationMethod } from './access/orchestration-method-access'
import { isPersonCaller } from './access/worker-approval-access'

export const ORCHESTRATION_BOT_CONVERSATION_METHOD = defineOrchestrationMethod({
  name: 'orchestration.botConversationRead',
  permission: 'workspace',
  params: BotConversationReadParams,
  access: {
    kind: 'localOnly',
    targets: { chatId: 'session' },
    rule: ({ ctx }) => {
      if (!isPersonCaller(ctx)) {
        throw new OrchestrationError(
          'owner_required',
          'Read the conversation from your Orca client.'
        )
      }
    }
  },
  handler: async ({ chatId, before }, ctx) => {
    const { runtime } = ctx
    const store = await runtime.openAgentSessionRecordStore()
    const record = store.getConversation(chatId)
    if (
      !record ||
      isBotGroupMemberSession(chatId) ||
      !clientReadsStructuredSessionAgent(ctx, record.provider)
    ) {
      throw new OrchestrationError('session_not_found', 'This chat is unavailable on this Orca.')
    }
    const addressId = canonicalOrcaSessionId(chatId, conversationRecordReader(store))
    const successor = clearedInto(record)
    const clearedAt = successor ? store.getConversation(successor)?.createdAt : undefined
    // Avoid showing later mail on a cleared chat if its successor's timing is no longer available.
    if (successor && clearedAt === undefined) {
      return { events: [], nextBefore: null }
    }
    const second = (ms: number) => Math.floor(ms / 1000) * 1000
    return readBotConversationEvents(
      runtime.getOrchestrationDb(),
      {
        chatId,
        addressId,
        worktreeId: record.location.workspaceId,
        after: addressId === chatId ? null : second(record.createdAt),
        beforeClear: clearedAt === undefined ? null : second(clearedAt)
      },
      runtime.orchestrationSenderNames.snapshotReader(),
      before
    )
  }
})
