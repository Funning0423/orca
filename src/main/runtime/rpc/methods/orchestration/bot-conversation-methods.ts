import {
  BotConversationReadParams,
  type BotConversationEventPage
} from '../../../../../shared/orchestration/mailbox/bot-conversation-events'
import {
  parseOrcaSessionAddress,
  type OrcaSessionId
} from '../../../../../shared/agent-session/identity/orca-session-address'
import { isBotGroupMemberSession } from '../../../../../shared/bots/bot-group'
import { canonicalOrcaSessionId } from '../../../orchestration/addressing/session-lineage/canonical-orca-session-id'
import {
  clearedInto,
  conversationRecordReader
} from '../../../orchestration/addressing/session-lineage/structured-session-lineage'
import { readBotConversationEvents } from '../../../orchestration/mailbox/bot-conversation-read'
import { OrchestrationError } from '../../../orchestration/orchestration-error'
import { currentRunCoordinatorOrcaSessionId } from '../../../orchestration/db/runs/run-coordinator-orca-session'
import type { RpcContext } from '../../core'
import { clientReadsStructuredSessionAgent } from '../structured-sessions/structured-agent-session-policy'
import {
  defineOrchestrationMethod,
  defineOrchestrationStreamingMethod
} from './access/orchestration-method-access'
import { isPersonCaller } from './access/worker-approval-access'
import { streamUntilClosed } from './crew-methods'

const access = {
  kind: 'localOnly',
  targets: { chatId: 'session' },
  rule: ({ ctx }: { ctx: RpcContext }) => {
    if (!isPersonCaller(ctx)) {
      throw new OrchestrationError('owner_required', 'Read the conversation from your Orca client.')
    }
  }
} as const

type SessionStore = Awaited<ReturnType<RpcContext['runtime']['openAgentSessionRecordStore']>>

function conversationReader(ctx: RpcContext, store: SessionStore, chatId: OrcaSessionId) {
  const { runtime } = ctx
  const db = runtime.getOrchestrationDb()
  const records = conversationRecordReader(store)
  const second = (ms: number) => Math.floor(ms / 1000) * 1000
  return (
    before?: NonNullable<BotConversationEventPage['nextBefore']>
  ): BotConversationEventPage => {
    const record = store.getConversation(chatId)
    if (
      !record ||
      isBotGroupMemberSession(chatId) ||
      !clientReadsStructuredSessionAgent(ctx, record.provider)
    ) {
      throw new OrchestrationError('session_not_found', 'This chat is unavailable on this Orca.')
    }
    const addressId = canonicalOrcaSessionId(chatId, records)
    const successor = clearedInto(record)
    const clearedAt = successor ? store.getConversation(successor)?.createdAt : undefined
    if (successor && clearedAt === undefined) {
      return { events: [], nextBefore: null }
    }
    return readBotConversationEvents(
      db,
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
}

export const ORCHESTRATION_BOT_CONVERSATION_METHODS = [
  defineOrchestrationMethod({
    name: 'orchestration.botConversationRead',
    permission: 'workspace',
    access,
    params: BotConversationReadParams,
    handler: async ({ chatId, before }, ctx) =>
      conversationReader(ctx, await ctx.runtime.openAgentSessionRecordStore(), chatId)(before)
  }),
  defineOrchestrationStreamingMethod({
    name: 'orchestration.botConversationSubscribe',
    permission: 'workspace',
    access,
    params: BotConversationReadParams,
    handler: ({ chatId }, ctx, emit) =>
      streamUntilClosed(
        'bot-conversation',
        ctx,
        () => emit({ type: 'end' }),
        (store) => {
          const db = ctx.runtime.getOrchestrationDb()
          const read = conversationReader(ctx, store, chatId)
          const records = conversationRecordReader(store)
          const ownsAddress = (address: string) => {
            const root = canonicalOrcaSessionId(chatId, records)
            const run = address.startsWith('run:') ? db.getRunRaw(address.slice(4)) : undefined
            const recipient = run
              ? currentRunCoordinatorOrcaSessionId(run)
              : address.startsWith('dispatch:')
                ? db.getDispatchContextById(address.slice(9))?.assignee_orca_session_id
                : parseOrcaSessionAddress(address)
            return recipient === root || recipient === chatId
          }
          let previous = ''
          const publish = (page: BotConversationEventPage) => {
            const next = JSON.stringify(page)
            if (next !== previous) {
              previous = next
              emit({ type: 'page', page })
            }
          }
          publish(read())
          let closed = false
          let queued = false
          const stop = db.crewChanges.subscribe((facets) => {
            if (
              queued ||
              !(facets.has('traffic') || facets.has('topology') || facets.has('assignments'))
            ) {
              return
            }
            if (
              facets.size === 1 &&
              facets.has('traffic') &&
              facets.trafficAddresses &&
              ![...facets.trafficAddresses].some(ownsAddress)
            ) {
              return
            }
            queued = true
            // Crew mutations notify inside writes; the projection sees committed rows only.
            queueMicrotask(() => {
              queued = false
              if (!closed) {
                try {
                  publish(read())
                } catch {
                  emit({ type: 'unavailable' })
                }
              }
            })
          })
          return () => {
            closed = true
            stop()
          }
        }
      )
  })
]
