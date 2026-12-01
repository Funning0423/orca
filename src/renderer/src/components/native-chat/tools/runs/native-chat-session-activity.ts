import { isRoutineBotItemActivityNote } from '../../../../../../shared/bots/bot-item-note'
import type {
  NativeChatBlock,
  NativeChatMessage
} from '../../../../../../shared/native-chat/native-chat-types'
import { isNativeChatOrcaCard } from '../../../../../../shared/native-chat/native-chat-orca-card'
import { deriveNativeChatRowContent } from '../../../../../../shared/native-chat/transcript/row-content/native-chat-row-content'
import { nativeChatWorkRunEntries } from '../../../../../../shared/native-chat/transcript/folding/native-chat-work-run'
import { nativeChatToolRunHeader } from '../../../../../../shared/native-chat/tools/native-chat-tool-run-header'
import { nativeChatToolRunViewedImages } from '../../../../../../shared/native-chat/tools/native-chat-tool-viewed-images'
import type { NativeChatDiffReveal } from '../../../../../../shared/native-chat/tools/native-chat-turn-diffs'
import type {
  NativeChatMessageSlot,
  NativeChatTranscriptSlot
} from '../../conversation/slots/native-chat-transcript-slots'

export type NativeChatSessionActivityEntry = {
  id: string
  turnKey: string | undefined
  turnMessageId: string | null
  turnPromptLabel: string | null
  timestamp: number | null
} & (
  | {
      kind: 'tool'
      blocks: NativeChatBlock[]
      workRun?: readonly NativeChatMessage[]
      callCount: number
    }
  | { kind: 'notice'; messages: readonly NativeChatMessage[] }
)

export type NativeChatSessionActivityResult = {
  visibleSlots: NativeChatTranscriptSlot[]
  consolidatedMessageIds: ReadonlySet<string>
  entries: readonly NativeChatSessionActivityEntry[]
  allBlocks: NativeChatBlock[]
  totalCallCount: number
  totalNoticeCount: number
}

type ConsolidateOptions = {
  /** Only consolidate in default main-thread view (not subagent sheets or expand-all mode). */
  enabled: boolean
  revealedDiff: NativeChatDiffReveal | null
}

function promptPreview(message: NativeChatMessage): string | null {
  const text = deriveNativeChatRowContent(message.blocks).markdown.replace(/\s+/g, ' ').trim()
  return text.length > 0 ? text : null
}

function slotMembers(slot: NativeChatMessageSlot): readonly NativeChatMessage[] {
  return slot.workRun ?? [slot.message]
}

function isOrdinarySucceededToolRun(
  slot: NativeChatMessageSlot,
  revealedDiff: NativeChatDiffReveal | null
): { blocks: NativeChatBlock[]; callCount: number; hasInlineBody: boolean } | null {
  if (!slot.drawsMessage || slot.receipt !== undefined || slot.itemNotes !== undefined) {
    return null
  }
  if (isNativeChatOrcaCard(slot.message)) {
    return null
  }
  if (slot.message.role !== 'assistant' && slot.message.role !== 'tool' && !slot.workRun) {
    return null
  }
  const members = slotMembers(slot)
  for (const member of members) {
    if (
      revealedDiff?.messageId === member.id ||
      isNativeChatOrcaCard(member) ||
      member.agentStart ||
      member.orcaNotice ||
      member.botItemNote ||
      member.automationRun ||
      member.automationSaved ||
      member.automationRunNotStarted ||
      member.waitEnded
    ) {
      return null
    }
    const memberContent = deriveNativeChatRowContent(member.blocks)
    if (memberContent.subagentGroups.length > 0 || memberContent.backgroundTasks.length > 0) {
      return null
    }
  }
  const headContent = deriveNativeChatRowContent(slot.message.blocks)
  const blocks = slot.workRun ? nativeChatWorkRunEntries(slot.workRun).blocks : headContent.tools
  if (blocks.length === 0) {
    return null
  }
  const header = nativeChatToolRunHeader(blocks, {
    activeTurnIsWorking: slot.activeTurnIsWorking,
    trailing: slot.trailingRun
  })
  if (
    header.work.length === 0 ||
    header.callCount === 0 ||
    header.live ||
    !header.succeeded ||
    header.asks.length > 0 ||
    header.askIsActive
  ) {
    return null
  }
  if (nativeChatToolRunViewedImages(header.work).length > 0) {
    return null
  }
  const hasInlineBody = headContent.markdown.length > 0 || headContent.hasImages
  return { blocks, callCount: header.callCount, hasInlineBody }
}

function routineNotice(message: NativeChatMessage): boolean {
  if (
    message.agentStart &&
    message.agentFollowUp === 'reopened' &&
    !message.agentHandoff &&
    message.from
  ) {
    return true
  }
  return isRoutineBotItemActivityNote(message.botItemNote)
}

function activityNotice(slot: NativeChatMessageSlot): readonly NativeChatMessage[] | null {
  if (!slot.drawsMessage || slot.receipt !== undefined) {
    return null
  }
  const messages = slot.itemNotes ?? [slot.message]
  return messages.every(routineNotice) ? messages : null
}

/**
 * Consolidate ordinary completed successful tool runs across a conversation into one ordered
 * activity list, keeping live runs, failures, interruptions, approvals, asks, viewed images,
 * subagents, diff reveals, and Bot handoffs inline in the transcript.
 */
export function consolidateNativeChatSessionActivity(
  slots: readonly NativeChatTranscriptSlot[],
  options: ConsolidateOptions
): NativeChatSessionActivityResult {
  const emptyIds = new Set<string>()
  if (!options.enabled || slots.length === 0) {
    return {
      visibleSlots: [...slots],
      consolidatedMessageIds: emptyIds,
      entries: [],
      allBlocks: [],
      totalCallCount: 0,
      totalNoticeCount: 0
    }
  }

  const visibleSlots: NativeChatTranscriptSlot[] = []
  const consolidatedMessageIds = new Set<string>()
  const entries: NativeChatSessionActivityEntry[] = []
  const allBlocks: NativeChatBlock[] = []
  let totalCallCount = 0
  let totalNoticeCount = 0

  const promptByTurn = new Map<string, { id: string; label: string | null }>()
  let lastUserPrompt: { id: string; label: string | null } | null = null
  let previousRemoved = false

  for (const slot of slots) {
    if (slot.kind !== 'message') {
      visibleSlots.push(slot)
      previousRemoved = false
      continue
    }

    if (slot.message.role === 'user' && slot.drawsMessage) {
      const prompt = { id: slot.message.id, label: promptPreview(slot.message) }
      lastUserPrompt = prompt
      if (slot.turnKey !== undefined && !promptByTurn.has(slot.turnKey)) {
        promptByTurn.set(slot.turnKey, prompt)
      }
      visibleSlots.push(
        previousRemoved && slot.followsActivity ? { ...slot, followsActivity: undefined } : slot
      )
      previousRemoved = false
      continue
    }

    const notice = activityNotice(slot)
    const consolidated = notice ? null : isOrdinarySucceededToolRun(slot, options.revealedDiff)
    if (!consolidated && !notice) {
      visibleSlots.push(
        previousRemoved && slot.followsActivity ? { ...slot, followsActivity: undefined } : slot
      )
      previousRemoved = false
      continue
    }

    const prompt = slot.turnKey === undefined ? lastUserPrompt : promptByTurn.get(slot.turnKey)
    const item = {
      id: slot.message.id,
      turnKey: slot.turnKey,
      turnMessageId: prompt?.id ?? null,
      turnPromptLabel: prompt?.label ?? null,
      timestamp: slot.message.timestamp
    }
    if (notice) {
      entries.push({ ...item, kind: 'notice', messages: notice })
      totalNoticeCount += notice.length
    } else if (consolidated) {
      entries.push({
        ...item,
        kind: 'tool',
        blocks: consolidated.blocks,
        workRun: slot.workRun,
        callCount: consolidated.callCount
      })
      allBlocks.push(...consolidated.blocks)
      totalCallCount += consolidated.callCount
    }

    if (consolidated?.hasInlineBody) {
      consolidatedMessageIds.add(slot.message.id)
      visibleSlots.push(
        previousRemoved && slot.followsActivity ? { ...slot, followsActivity: undefined } : slot
      )
      previousRemoved = false
      continue
    }

    // Tool-only slot: preserve turn chrome if attached, otherwise omit so no blank gap interrupts prose.
    if (slot.status || slot.turnDiff || slot.openedPullRequests) {
      visibleSlots.push({
        ...slot,
        drawsMessage: false,
        followsActivity: previousRemoved ? undefined : slot.followsActivity
      })
      previousRemoved = false
    } else {
      previousRemoved = true
    }
  }

  return {
    visibleSlots,
    consolidatedMessageIds,
    entries,
    allBlocks,
    totalCallCount,
    totalNoticeCount
  }
}
