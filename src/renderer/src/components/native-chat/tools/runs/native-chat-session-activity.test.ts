import { describe, expect, it } from 'vitest'
import type {
  NativeChatBlock,
  NativeChatMessage
} from '../../../../../../shared/native-chat/native-chat-types'
import { nativeChatTailAfterTools } from '../../conversation/slots/native-chat-tool-tail-activity'
import { buildNativeChatTranscriptSlots } from '../../conversation/slots/native-chat-transcript-slots'
import { DEFAULT_ROW_TYPOGRAPHY } from '../../viewport/virtualization/native-chat-row-height-estimate'
import { consolidateNativeChatSessionActivity } from './native-chat-session-activity'

const BASE_TS = Date.parse('2026-11-30T18:00:00.000Z')

function userMsg(id: string, text: string, offsetMs: number): NativeChatMessage {
  return {
    id,
    role: 'user',
    source: 'transcript',
    timestamp: BASE_TS + offsetMs,
    blocks: [{ type: 'text', text }]
  }
}

function toolMsg(
  id: string,
  command: string,
  offsetMs: number,
  options: {
    state?: 'completed' | 'running' | 'failed'
    endedAs?: 'interrupted'
    toolName?: string
    input?: Record<string, unknown>
    output?: string
  } = {}
): NativeChatMessage {
  const callId = `call-${id}`
  const state = options.state ?? 'completed'
  const blocks: NativeChatBlock[] = [
    {
      type: 'tool-call',
      callId,
      name: options.toolName ?? 'Bash',
      input: options.input ?? { command },
      state,
      ...(options.endedAs ? { endedAs: options.endedAs } : {})
    }
  ]
  if (state !== 'running' && options.endedAs !== 'interrupted') {
    blocks.push({
      type: 'tool-result',
      callId,
      output: options.output ?? 'ok',
      ...(state === 'failed' ? { isError: true } : {})
    })
  }
  return {
    id,
    role: 'assistant',
    source: 'transcript',
    timestamp: BASE_TS + offsetMs,
    blocks
  }
}

function replyMsg(
  id: string,
  text: string,
  offsetMs: number,
  extraBlocks: NativeChatBlock[] = []
): NativeChatMessage {
  return {
    id,
    role: 'assistant',
    source: 'transcript',
    timestamp: BASE_TS + offsetMs,
    blocks: [...extraBlocks, { type: 'text', text }]
  }
}

function buildSlots(
  messages: NativeChatMessage[],
  turnKeys: readonly (string | undefined)[],
  overrides: Partial<Parameters<typeof buildNativeChatTranscriptSlots>[0]> = {}
) {
  return buildNativeChatTranscriptSlots({
    typography: DEFAULT_ROW_TYPOGRAPHY,
    messages,
    turnKeys,
    liveTurnKey: undefined,
    receipts: new Map(),
    turnStatuses: { active: null, completedByTurn: {} },
    turnDiffs: new Map(),
    openedPullRequests: new Map(),
    expandedTurnKeys: new Set(),
    isWorking: false,
    lifecycleWorking: false,
    ...overrides
  })
}

describe('consolidateNativeChatSessionActivity', () => {
  it('consolidates multi-turn tool-only work runs in reading order and removes inline gaps', () => {
    const messages: NativeChatMessage[] = [
      userMsg('u1', 'Check sidebar layout', 0),
      toolMsg('t1-1', 'git status', 1_000),
      toolMsg('t1-2', 'pnpm exec oxlint src/renderer', 2_000),
      toolMsg('t1-3', 'git diff --stat', 3_000),
      replyMsg('a1', 'Sidebar layout verified.', 4_000),
      userMsg('u2', 'Check composer surface', 10_000),
      toolMsg('t2-1', 'rg composer-glass src/renderer', 11_000),
      toolMsg('t2-2', 'pnpm tc:web', 12_000),
      toolMsg('t2-3', 'git status -s', 13_000),
      replyMsg('a2', 'Composer surface verified.', 14_000)
    ]
    const turnKeys = ['u1', 'u1', 'u1', 'u1', 'u1', 'u2', 'u2', 'u2', 'u2', 'u2']
    const slots = buildSlots(messages, turnKeys)

    const result = consolidateNativeChatSessionActivity(slots, {
      enabled: true,
      revealedDiff: null
    })

    expect(result.entries.map((entry) => entry.id)).toEqual(['t1-1', 't2-1'])
    expect(result.entries.map((entry) => entry.turnMessageId)).toEqual(['u1', 'u2'])
    expect(result.entries.map((entry) => entry.turnPromptLabel)).toEqual([
      'Check sidebar layout',
      'Check composer surface'
    ])
    expect(
      result.entries.flatMap((entry) => (entry.kind === 'tool' ? [entry.callCount] : []))
    ).toEqual([3, 3])
    expect(result.totalCallCount).toBe(6)
    expect(
      result.visibleSlots.map((slot) => (slot.kind === 'message' ? slot.message.id : slot.agentId))
    ).toEqual(['u1', 'a1', 'u2', 'a2'])
    for (const slot of result.visibleSlots) {
      if (slot.kind === 'message') {
        expect(slot.followsActivity).toBeUndefined()
      }
    }
  })

  it('consolidates mixed prose+tool rows by recording consolidatedMessageIds while keeping prose inline', () => {
    const messages: NativeChatMessage[] = [
      userMsg('u1', 'Summarize changes', 0),
      replyMsg('a1', 'Done summarizing.', 2_000, [
        {
          type: 'tool-call',
          callId: 'c1',
          name: 'Read',
          input: { file_path: 'src/renderer/src/assets/main.css' },
          state: 'completed'
        },
        { type: 'tool-result', callId: 'c1', output: 'ok' }
      ])
    ]
    const slots = buildSlots(messages, ['u1', 'u1'])

    const result = consolidateNativeChatSessionActivity(slots, {
      enabled: true,
      revealedDiff: null
    })

    expect(result.entries).toHaveLength(1)
    expect(result.consolidatedMessageIds.has('a1')).toBe(true)
    expect(
      result.visibleSlots.map((slot) => (slot.kind === 'message' ? slot.message.id : slot.agentId))
    ).toEqual(['u1', 'a1'])
  })

  it('keeps live, failed, interrupted, ask, diff-reveal, and handoff rows inline', () => {
    const messages: NativeChatMessage[] = [
      userMsg('u1', 'Run checks', 0),
      toolMsg('t-fail', 'pnpm test', 1_000, { state: 'failed', output: '1 failed' }),
      replyMsg('a1', 'Tests failed.', 2_000),
      userMsg('u2', 'Retry interrupted command', 10_000),
      toolMsg('t-int', 'pnpm build', 11_000, { state: 'failed', endedAs: 'interrupted' }),
      userMsg('u3', 'Ask before deploy', 20_000),
      toolMsg('t-ask', '', 21_000, {
        toolName: 'AskUserQuestion',
        input: { question: 'Deploy now?' }
      }),
      userMsg('u4', 'Reveal diff target', 30_000),
      toolMsg('t-diff', 'edit main.css', 31_000),
      {
        id: 'handoff-1',
        role: 'user',
        source: 'transcript',
        timestamp: BASE_TS + 35_000,
        agentStart: true,
        from: {
          kind: 'agent',
          senders: [
            {
              party: {
                address: 'orca_session_id:chat-atlas',
                terminalHandle: null,
                orcaSessionId: null
              },
              name: 'Atlas Assistant',
              agent: 'claude',
              relation: 'coordinator',
              bot: true
            }
          ],
          orchestration: null
        },
        blocks: [{ type: 'text', text: 'Handed off desktop verification task.' }]
      },
      userMsg('u5', 'Live work', 40_000),
      toolMsg('t-live', 'pnpm check:changed', 41_000, { state: 'running' })
    ]
    const turnKeys = ['u1', 'u1', 'u1', 'u2', 'u2', 'u3', 'u3', 'u4', 'u4', 'handoff-1', 'u5', 'u5']
    const slots = buildSlots(messages, turnKeys, { isWorking: true, liveTurnKey: 'u5' })

    const result = consolidateNativeChatSessionActivity(slots, {
      enabled: true,
      revealedDiff: { messageId: 't-diff', editKey: 'call-t-diff', fileIndex: 0, requestId: 1 }
    })

    expect(result.entries).toHaveLength(0)
    expect(result.consolidatedMessageIds.size).toBe(0)
    const visibleIds = result.visibleSlots.map((slot) =>
      slot.kind === 'message' ? slot.message.id : slot.agentId
    )
    expect(visibleIds).toContain('t-fail')
    expect(visibleIds).toContain('t-int')
    expect(visibleIds).toContain('t-ask')
    expect(visibleIds).toContain('t-diff')
    expect(visibleIds).toContain('handoff-1')
    expect(visibleIds).toContain('t-live')
  })

  it('does not link an older-page fragment to a different turn when its prompt is absent', () => {
    const slots = buildSlots(
      [
        userMsg('u1', 'Different prompt', 0),
        replyMsg('a1', 'Reply for the first prompt.', 500),
        toolMsg('partial', 'git status', 1_000)
      ],
      ['u1', 'u1', 'unloaded-turn']
    )
    const result = consolidateNativeChatSessionActivity(slots, {
      enabled: true,
      revealedDiff: null
    })

    expect(result.entries).toMatchObject([
      { id: 'partial', turnKey: 'unloaded-turn', turnMessageId: null, turnPromptLabel: null }
    ])
  })

  it('preserves tool activity for an Orca notice and a running call whose turn has settled', () => {
    const slots = buildSlots(
      [
        userMsg('u1', 'Read repository', 0),
        { ...toolMsg('notice', 'git status', 1_000), orcaNotice: 'took-over' },
        replyMsg('a1', 'Orca took over.', 2_000),
        userMsg('u2', 'Check older call', 3_000),
        toolMsg('running', 'git log', 4_000, { state: 'running' }),
        userMsg('u3', 'Check old tool result', 5_000),
        replyMsg('error', 'Unable to read.', 6_000, [
          { type: 'tool-call', callId: 'old-call', name: 'Bash', input: {} },
          { type: 'tool-result', callId: 'old-call', output: 'Error', isError: true }
        ])
      ],
      ['u1', 'u1', 'u1', 'u2', 'u2', 'u3', 'u3']
    )
    const result = consolidateNativeChatSessionActivity(slots, {
      enabled: true,
      revealedDiff: null
    })

    expect(result.entries).toEqual([])
    expect(result.visibleSlots).toEqual(slots)
  })

  it('preserves turn chrome when a consolidated tool-only slot carries turnDiff or status', () => {
    const messages: NativeChatMessage[] = [
      userMsg('u1', 'Apply patch', 0),
      toolMsg('t1', 'apply patch', 1_000)
    ]
    const slots = buildSlots(messages, ['u1', 'u1'], {
      turnDiffs: new Map([
        [
          'u1',
          {
            files: [
              {
                path: 'src/renderer/src/assets/main.css',
                added: 4,
                removed: 1,
                deleted: false,
                truncated: false,
                target: { messageId: 't1', editKey: 'call-t1', fileIndex: 0 },
                edits: []
              }
            ],
            added: 4,
            removed: 1,
            truncated: false
          }
        ]
      ])
    })

    const result = consolidateNativeChatSessionActivity(slots, {
      enabled: true,
      revealedDiff: null
    })

    expect(result.entries).toHaveLength(1)
    const chromeSlot = result.visibleSlots.find(
      (slot) => slot.kind === 'message' && slot.message.id === 't1'
    )
    expect(chromeSlot?.kind).toBe('message')
    if (chromeSlot?.kind === 'message') {
      expect(chromeSlot.drawsMessage).toBe(false)
      expect(chromeSlot.turnDiff?.files).toHaveLength(1)
    }
  })

  it('leaves every slot untouched when consolidation is disabled (e.g. expand-all or subagent sheet)', () => {
    const messages: NativeChatMessage[] = [
      userMsg('u1', 'Check status', 0),
      toolMsg('t1', 'git status', 1_000),
      replyMsg('a1', 'Clean.', 2_000)
    ]
    const slots = buildSlots(messages, ['u1', 'u1', 'u1'])

    const result = consolidateNativeChatSessionActivity(slots, {
      enabled: false,
      revealedDiff: null
    })

    expect(result.entries).toHaveLength(0)
    expect(result.visibleSlots).toHaveLength(slots.length)
  })
})

it('uses a matching foreground command row for activity and preserves distinct progress', () => {
  const active = toolMsg('current', 'git status', 1_000, { state: 'running', toolName: 'shell' })
  const slots = buildSlots([userMsg('u1', 'Review state', 0), active], ['u1', 'u1'], {
    isWorking: true,
    liveTurnKey: 'u1'
  })
  const command = {
    activityText: 'Running a command',
    thinking: false,
    stopping: false,
    reasoning: null
  }
  expect(nativeChatTailAfterTools(command, slots, 'call-current')).toBeNull()
  expect(nativeChatTailAfterTools(command, slots)).toBeNull()
  expect(nativeChatTailAfterTools(command, slots, 'call-next')).toBe(command)
  expect(nativeChatTailAfterTools(command, [])).toBe(command)
  const composing = { ...command, activityText: 'Preparing the change summary' }
  expect(nativeChatTailAfterTools(composing, slots)).toBe(composing)
  const stopping = { ...command, stopping: true }
  expect(nativeChatTailAfterTools(stopping, slots, 'call-current')).toBe(stopping)
})

it('moves settled work and historical routine Bot records while retaining actionable rows', () => {
  const note = (id: string, to: 'working' | 'needs_you' | 'done'): NativeChatMessage => ({
    ...replyMsg(id, '', 2_000),
    role: 'system',
    botItemNote: {
      noteId: id,
      by: 'bot',
      entries: [
        {
          uid: 'item',
          number: 1,
          title: 'Verify the fixture',
          event: 'status',
          from: 'planned',
          to,
          status: to
        }
      ]
    }
  })
  const reopened: NativeChatMessage = {
    ...replyMsg('reopen', 'Open existing worker to check output', 4_000),
    role: 'system',
    agentStart: true,
    agentFollowUp: 'reopened',
    from: { kind: 'agent', senders: [], orchestration: null }
  }
  const handoff = { ...reopened, id: 'handoff', agentHandoff: true as const }
  const slots = buildSlots(
    [
      userMsg('u1', 'Verify the fixture', 0),
      toolMsg('completed', 'git status', 1_000),
      note('update', 'working'),
      note('blocked', 'needs_you'),
      note('settled', 'done'),
      reopened,
      handoff,
      toolMsg('running', 'git log', 5_000, { state: 'running' })
    ],
    ['u1', 'u1', 'u1', 'u1', 'u1', 'u1', 'u1', 'u1'],
    { isWorking: true, liveTurnKey: 'u1' }
  )

  const result = consolidateNativeChatSessionActivity(slots, { enabled: true, revealedDiff: null })
  expect(result.entries.map((entry) => entry.id)).toEqual([
    'completed',
    'update',
    'settled',
    'reopen'
  ])
  expect(result.totalCallCount).toBe(1)
  expect(result.totalNoticeCount).toBe(3)
  expect(
    result.visibleSlots.flatMap((slot) =>
      slot.kind === 'message' && slot.drawsMessage ? [slot.message.id] : []
    )
  ).toEqual(['u1', 'blocked', 'handoff', 'running'])
})
