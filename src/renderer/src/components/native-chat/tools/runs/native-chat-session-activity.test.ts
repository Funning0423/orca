import { expect, it } from 'vitest'
import type { NativeChatBlock } from '../../../../../../shared/native-chat/native-chat-types'
import type { NativeChatMessageSlot } from '../../conversation/slots/native-chat-transcript-slots'
import { consolidateNativeChatSessionActivity } from './native-chat-session-activity'

function slot(
  id: string,
  blocks: NativeChatBlock[],
  overrides: Partial<NativeChatMessageSlot> = {}
): NativeChatMessageSlot {
  return {
    kind: 'message',
    message: { id, role: 'assistant', source: 'transcript', timestamp: 1, blocks },
    turnKey: id,
    activeTurnIsWorking: false,
    trailingRun: true,
    receipt: undefined,
    status: undefined,
    folded: false,
    drawsMessage: true,
    turnFolds: false,
    turnDiff: undefined,
    estimatedHeight: 48,
    ...overrides
  }
}

function call(state: 'completed' | 'failed' | 'running' = 'completed'): NativeChatBlock {
  return { type: 'tool-call', name: 'shell', state, input: {} }
}

it('consolidates only settled successful groups and preserves prose and later inline exceptions', () => {
  const ordinary = slot('ordinary', [call()])
  const prose = slot('prose', [{ type: 'text', text: 'The work is ready.' }, call()])
  const slots = [
    ordinary,
    slot('failed', [call('failed')]),
    slot('running-with-settled-turn', [call('running')]),
    slot('active-turn', [call()], { activeTurnIsWorking: true }),
    slot('error-result', [call(), { type: 'tool-result', output: 'Error', isError: true }]),
    prose
  ]
  const actual = consolidateNativeChatSessionActivity(slots, { enabled: true, revealedDiff: null })
  expect(actual.entries.map((entry) => entry.id)).toEqual(['ordinary', 'prose'])
  expect(actual.totalCallCount).toBe(2)
  expect([...actual.consolidatedMessageIds]).toEqual(['prose'])
  expect(actual.visibleSlots).toEqual(slots.slice(1))
})
