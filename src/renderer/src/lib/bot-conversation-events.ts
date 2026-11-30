import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { BotConversationEventPage } from '../../../shared/orchestration/mailbox/bot-conversation-events'
import type { RuntimeClientTarget } from '../../../shared/remote-runtime/host-catalog/runtime-client-target'

export function readBotConversationEvents(
  target: RuntimeClientTarget,
  chatId: string,
  before?: NonNullable<BotConversationEventPage['nextBefore']>,
  signal?: AbortSignal
): Promise<BotConversationEventPage> {
  return callRuntimeRpc(
    target,
    'orchestration.botConversationRead',
    { chatId, before },
    {
      background: true,
      signal
    }
  )
}
