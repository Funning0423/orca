import { expect, it } from 'vitest'
import {
  createOrcaSessionId,
  formatOrcaSessionAddress
} from '../../../../shared/agent-session/identity/orca-session-address'
import { OrchestrationDb } from '../db/orchestration-db'
import type { MessageInsert } from '../db/messages/message-insert'
import { readBotConversationEvents } from './bot-conversation-read'

const main = createOrcaSessionId(() => 'chat-main')
const peer = createOrcaSessionId(() => 'chat-gemini')
const mainAddress = formatOrcaSessionAddress(main)
const peerAddress = formatOrcaSessionAddress(peer)

it('projects only the chat’s mail and real handoffs in time order, across old and new records', () => {
  const db = new OrchestrationDb(':memory:')
  try {
    const run = db.createRun({
      objective: 'Review',
      coordinatorOrcaSessionId: main,
      coordinatorHandle: null,
      coordinatorPaneKey: null
    })
    db.db
      .prepare(
        "UPDATE runs SET updated_at = '2026-11-30 10:00:00', consumer_generation = 2, coordinator_orca_session_id_generation = 2 WHERE id = ?"
      )
      .run(run.id)
    const task = db.createTask({
      runId: run.id,
      taskTitle: 'Review the event feed',
      spec: 'Internal launch instructions'
    })
    const { dispatch } = db.createStartingWorkerDispatch({
      creator: { kind: 'session', orcaSessionId: main },
      maxDepth: 10,
      taskId: task.id,
      startOptions: {}
    })
    db.db
      .prepare(
        "UPDATE dispatch_contexts SET created_at = '2026-11-30 10:01:00', assignee_orca_session_id = ? WHERE id = ?"
      )
      .run(peer, dispatch.id)
    const runAddress = `run:${run.id}`
    const dispatchAddress = `dispatch:${dispatch.id}`
    const insert = (id: string, time: string, message: MessageInsert) => {
      db.insertMessage({ ...message, id })
      db.db.prepare('UPDATE messages SET created_at = ? WHERE id = ?').run(time, id)
    }
    insert('question', '2026-11-30 10:03:00', {
      from: dispatchAddress,
      to: runAddress,
      runId: run.id,
      subject: 'Which cutoff?',
      type: 'question'
    })
    insert('reply', '2026-11-30 10:05:00', {
      from: mainAddress,
      to: dispatchAddress,
      subject: 'Reply',
      body: 'Use the committed cutoff.',
      replyTo: 'question',
      threadId: 'question'
    })
    insert('late', '2026-11-30T10:02:00.000Z', {
      from: mainAddress,
      to: peerAddress,
      subject: 'Review scope',
      type: 'handoff'
    })
    insert('result', '2026-11-30 10:06:00', {
      from: dispatchAddress,
      to: runAddress,
      subject: 'Done',
      body: 'Reviewed the cutoff.',
      type: 'worker_done',
      runId: run.id
    })
    db.recordAttemptObservation({
      id: 'worker_report:result',
      dispatchId: dispatch.id,
      sequence: 1,
      authorityId: `run_home:${run.id}`,
      authorityClock: 'home',
      facet: 'worker_report',
      payload: { status: 'accepted', outcome: 'succeeded' },
      homeReceivedAt: Date.UTC(2026, 10, 30, 10, 6)
    })
    insert('repeat-result', '2026-11-30 10:06:01', {
      from: dispatchAddress,
      to: runAddress,
      subject: 'Repeated result',
      type: 'worker_done',
      runId: run.id
    })
    db.recordAttemptObservation({
      id: 'worker_report:repeat-result',
      dispatchId: dispatch.id,
      sequence: 2,
      authorityId: `run_home:${run.id}`,
      authorityClock: 'home',
      facet: 'worker_report',
      payload: { status: 'accepted', outcome: 'succeeded' },
      homeReceivedAt: Date.UTC(2026, 10, 30, 10, 6, 1)
    })
    insert('private', '2026-11-30 10:04:00', {
      from: peerAddress,
      to: 'orca_session_id:chat-third',
      runId: run.id,
      subject: 'Private',
      type: 'question',
      threadId: 'question'
    })
    insert('previous-coordinator', '2026-11-30 09:59:59', {
      from: peerAddress,
      to: runAddress,
      runId: run.id,
      subject: 'Earlier owner',
      type: 'question'
    })
    insert('system', '2026-11-30 10:04:00', {
      from: runAddress,
      to: mainAddress,
      runId: run.id,
      subject: 'Internal status',
      type: 'status'
    })
    insert('unverified-report', '2026-11-30 10:05:00', {
      from: dispatchAddress,
      to: runAddress,
      runId: run.id,
      subject: 'Unverified',
      type: 'worker_done'
    })

    const scope = {
      chatId: main,
      addressId: main,
      worktreeId: 'folder:fixture',
      after: null,
      beforeClear: null
    }
    const snapshot = ({ orcaSessionId }: { orcaSessionId: string | null }) =>
      orcaSessionId === main ? { name: 'GPT', agent: 'codex' } : { name: 'Gemini', agent: 'gemini' }
    const result = readBotConversationEvents(db, scope, snapshot)
    expect(
      result.events.map(({ id, author, recipient, kind, text, threadId, replyTo }) => [
        id,
        author.name,
        recipient.name,
        kind,
        text,
        threadId,
        replyTo
      ])
    ).toEqual([
      [dispatchAddress, 'GPT', 'Gemini', 'handoff', 'Review the event feed', dispatchAddress, null],
      ['late', 'GPT', 'Gemini', 'handoff', 'Review scope', 'late', null],
      ['question', 'Gemini', 'GPT', 'question', 'Which cutoff?', 'question', null],
      ['reply', 'GPT', 'Gemini', 'reply', 'Use the committed cutoff.', 'question', 'question'],
      ['result', 'Gemini', 'GPT', 'result', 'Reviewed the cutoff.', dispatchAddress, null]
    ])
    expect(
      result.events.every((event) => event.chatId === main && event.worktreeId === 'folder:fixture')
    ).toBe(true)
    expect(db.getMessageById('question')?.read).toBe(0)

    for (let index = 0; index < 100; index++) {
      insert(`same-time-${index}`, '2026-11-30 10:07:00', {
        from: mainAddress,
        to: mainAddress,
        subject: 'Note to this chat',
        type: 'question'
      })
    }
    const recent = readBotConversationEvents(db, scope, snapshot)
    expect(recent.events.map(({ id }) => id)).toEqual(
      Array.from({ length: 100 }, (_, index) => `same-time-${index}`)
    )
    expect(recent.nextBefore).not.toBeNull()
    const earlier = readBotConversationEvents(db, scope, snapshot, recent.nextBefore ?? undefined)
    expect(earlier).toEqual(result)
  } finally {
    db.close()
  }
})
