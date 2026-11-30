import { z } from 'zod'
import { isOrcaSessionId } from '../../agent-session/identity/orca-session-address'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

export type BotConversationParty = {
  id: string
  name: string | null
  agent?: string
  chatId: string | null
}

export type BotConversationEvent = {
  id: string
  author: BotConversationParty
  recipient: BotConversationParty
  kind: 'message' | 'handoff' | 'question' | 'reply' | 'result'
  text: string
  /** Epoch milliseconds. Events in a page are ordered oldest first. */
  timestamp: number
  chatId: string
  worktreeId: string
  runId: string
  threadId: string
  replyTo: string | null
  outcome: 'succeeded' | 'failed' | null
  order: { source: 0 | 1; position: number }
}

const BotConversationCursor = lazyZodSchema(() =>
  z.object({
    timestamp: z.number().int(),
    source: z.union([z.literal(0), z.literal(1)]),
    position: z.number().int().nonnegative(),
    id: z.string().min(1).max(256)
  })
)

export type BotConversationEventPage = {
  events: BotConversationEvent[]
  nextBefore: z.infer<typeof BotConversationCursor> | null
}

export const BotConversationReadParams = lazyZodSchema(() =>
  z.object({
    chatId: z.string().refine(isOrcaSessionId),
    before: BotConversationCursor.optional()
  })
)
