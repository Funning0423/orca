import type { OrcaSessionId } from '../../../../shared/agent-session/identity/orca-session-address'
import { formatOrcaSessionAddress } from '../../../../shared/agent-session/identity/orca-session-address'
import type { AgentMessageSender } from '../../../../shared/agent-session/journal/agent-session-message-source'
import type {
  BotConversationEvent,
  BotConversationEventPage,
  BotConversationParty
} from '../../../../shared/orchestration/mailbox/bot-conversation-events'
import { clipAtWord } from '../../../../shared/text/surrogate-safe-text-slice'
import type { OrchestrationDb } from '../db/orchestration-db'
import type { MessageRow } from '../db/orchestration-records'
import { exposeUtcTimestamp } from '../db/utc-timestamp'
import { agentMessageSender, type SenderSnapshotResolver } from './senders/agent-message-sender'
import { structuredMailSource } from './structured-mail/structured-mail-source'

const PAGE_SIZE = 100

export type BotConversationScope = {
  chatId: OrcaSessionId
  addressId: OrcaSessionId
  worktreeId: string
  /** Whole seconds at a clear: older mail has no finer timestamp to prove which side it belongs to. */
  after: number | null
  beforeClear: number | null
}

type Cursor = NonNullable<BotConversationEventPage['nextBefore']>
type EventRow = Cursor &
  Pick<
    MessageRow,
    | 'run_id'
    | 'from_handle'
    | 'to_handle'
    | 'type'
    | 'thread_id'
    | 'reply_to'
    | 'payload'
    | 'answer_sender_snapshot'
    | 'created_at'
  > & {
    kind: BotConversationEvent['kind']
    outcome: BotConversationEvent['outcome']
    own_from: number
    own_to: number
    text: string
    remote_agent: string | null
  }

// Match the chat's actual endpoints, never all mail in a Run or with a matching thread id.
const EVENT_PAGE_SQL = `
  WITH scope(chat_id, address_id, address, exact_address, after, before_clear, page_time, page_source, page_position, page_id) AS (
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ), endpoints(address, bound_at, includes_bound_second) AS (
    SELECT address, NULL, 1 FROM scope
    UNION SELECT exact_address, NULL, 1 FROM scope
    UNION ALL
    SELECT 'dispatch:' || d.id, NULL, 1 FROM scope s JOIN dispatch_contexts d
      ON d.assignee_orca_session_id IN (s.chat_id, s.address_id)
      WHERE NOT EXISTS (SELECT 1 FROM federated_dispatches f WHERE f.dispatch_id = d.id)
    UNION ALL
    SELECT 'run:' || r.id, julianday(r.updated_at), r.consumer_generation = 1 FROM scope s JOIN runs r
      ON r.coordinator_orca_session_id IN (s.chat_id, s.address_id)
      WHERE r.coordinator_orca_session_id_generation = r.consumer_generation
        AND r.legacy = 0 AND r.home_database = 'this_database'
  ), scoped_mail AS (
    SELECT m.sequence, 1 AS own_from, 0 AS own_to
      FROM endpoints e JOIN messages m ON m.from_handle = e.address
      WHERE m.type <> 'heartbeat' AND (e.bound_at IS NULL OR julianday(m.created_at) > e.bound_at
        OR (e.includes_bound_second AND julianday(m.created_at) = e.bound_at))
    UNION ALL
    SELECT m.sequence, 0, 1 FROM endpoints e JOIN messages m ON m.to_handle = e.address
      WHERE m.type <> 'heartbeat' AND (e.bound_at IS NULL OR julianday(m.created_at) > e.bound_at
        OR (e.includes_bound_second AND julianday(m.created_at) = e.bound_at))
  ), mail AS (
    SELECT sequence, max(own_from) AS own_from, max(own_to) AS own_to
      FROM scoped_mail GROUP BY sequence
  ), events AS (
    SELECT m.id, m.run_id, m.from_handle, m.to_handle, m.type, m.payload, m.answer_sender_snapshot,
      m.created_at, mail.own_from, mail.own_to, 1 AS source, m.sequence AS position, NULL AS remote_agent,
      COALESCE(NULLIF(trim(substr(m.body, 1, 4096)), ''), substr(m.subject, 1, 4096)) AS text,
      COALESCE('dispatch:' || f.dispatch_id, m.thread_id, m.reply_to, m.id) AS thread_id,
      COALESCE(m.reply_to, q.message_id) AS reply_to,
      CASE WHEN f.id IS NOT NULL THEN 'result'
        WHEN m.type = 'handoff' THEN 'handoff' WHEN m.type = 'question' THEN 'question'
        WHEN m.reply_to IS NOT NULL OR q.message_id IS NOT NULL THEN 'reply' ELSE 'message' END AS kind,
      CASE json_extract(f.payload, '$.outcome') WHEN 'failed' THEN 'failed' WHEN 'succeeded' THEN 'succeeded' END AS outcome
    FROM mail JOIN messages m USING (sequence)
    LEFT JOIN question_threads q ON q.message_id = m.thread_id AND q.answer_message_id = m.id
    LEFT JOIN attempt_observation_facts f ON m.type = 'worker_done' AND f.id = 'worker_report:' || m.id
      AND f.facet = 'worker_report' AND json_extract(f.payload, '$.status') = 'accepted'
    WHERE m.delivery_contract <> 'audit_only' AND m.from_handle NOT LIKE 'orca:%'
      AND (m.type IN ('handoff', 'question') OR f.id IS NOT NULL OR (m.type = 'status' AND (
        m.reply_to IS NOT NULL OR q.message_id IS NOT NULL OR EXISTS (
          SELECT 1 FROM bot_requests b WHERE b.message_id = m.id AND b.purpose = 'status'
        ))))
    UNION ALL
    SELECT 'dispatch:' || d.id, d.run_id, s.address, 'dispatch:' || d.id, 'dispatch', NULL, NULL,
      d.created_at, 1, 0, 0, d.rowid, NULL, COALESCE(t.task_title, t.display_name, ''),
      'dispatch:' || d.id, NULL, 'handoff', NULL
    FROM scope s JOIN dispatch_contexts d ON d.creator_orca_session_id IN (s.chat_id, s.address_id)
    JOIN worker_dispatches w ON w.dispatch_id = d.id
    JOIN tasks t ON t.id = d.task_id
    WHERE d.assignee_orca_session_id IS NOT NULL OR d.assignee_handle IS NOT NULL
    UNION ALL
    SELECT 'dispatch:' || d.dispatch_id, d.run_id, s.address, 'dispatch:' || d.dispatch_id,
      'dispatch', NULL, NULL, d.created_at, 1, 0, 0, d.rowid, d.agent,
      COALESCE(t.task_title, t.display_name, ''), 'dispatch:' || d.dispatch_id, NULL, 'handoff', NULL
    FROM scope s JOIN remote_dispatches d ON d.creator_orca_session_id IN (s.chat_id, s.address_id)
    JOIN tasks t ON t.id = d.task_id
    WHERE d.asker_proven = 1 AND d.worker_state IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM dispatch_contexts local WHERE local.id = d.dispatch_id)
  ), dated AS (
    SELECT *, CAST(ROUND(unixepoch(created_at, 'subsec') * 1000) AS INTEGER) AS timestamp FROM events
  ), visible AS (
    SELECT dated.*, row_number() OVER (
      PARTITION BY kind, CASE WHEN kind = 'result' THEN thread_id ELSE id END
      ORDER BY source, position, id
    ) AS occurrence
    FROM dated, scope s WHERE timestamp IS NOT NULL
      AND (s.after IS NULL OR timestamp > s.after)
      AND (s.before_clear IS NULL OR timestamp < s.before_clear)
  )
  SELECT visible.* FROM visible, scope s WHERE occurrence = 1
    AND (s.page_time IS NULL OR (timestamp, source, position, id) < (s.page_time, s.page_source, s.page_position, s.page_id))
  ORDER BY timestamp DESC, source DESC, position DESC, id DESC LIMIT ${PAGE_SIZE + 1}`

function party(sender: AgentMessageSender): BotConversationParty {
  const chatId = sender.party.orcaSessionId
  return {
    id: chatId ?? sender.party.address,
    name: sender.name,
    ...(sender.agent ? { agent: sender.agent } : {}),
    chatId
  }
}

export function readBotConversationEvents(
  db: OrchestrationDb,
  scope: BotConversationScope,
  snapshot: SenderSnapshotResolver,
  before?: Cursor
): BotConversationEventPage {
  const address = formatOrcaSessionAddress(scope.addressId)
  const exactAddress = formatOrcaSessionAddress(scope.chatId)
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: EVENT_PAGE_SQL binds each union branch to the columns of EventRow.
  const rows = db.db
    .prepare(EVENT_PAGE_SQL)
    .all(
      scope.chatId,
      scope.addressId,
      address,
      exactAddress,
      scope.after,
      scope.beforeClear,
      before?.timestamp ?? null,
      before?.source ?? null,
      before?.position ?? null,
      before?.id ?? null
    ) as EventRow[]
  const own = { ...party(agentMessageSender(address, db, snapshot)), chatId: scope.chatId }
  const page = rows.slice(0, PAGE_SIZE)
  const oldest = rows.length > PAGE_SIZE ? page.at(-1) : undefined
  return {
    events: page.toReversed().map((row) => {
      const sentAt = exposeUtcTimestamp(row.created_at) ?? row.created_at
      const sender = row.own_from
        ? own
        : party(
            structuredMailSource({
              db,
              mailboxHandle: row.to_handle,
              dispatchId: null,
              batch: [{ ...row, created_at: sentAt }],
              senderSnapshot: snapshot
            }).senders[0]!
          )
      const to = row.own_to
        ? own
        : party(agentMessageSender(row.to_handle, db, snapshot, undefined, sentAt))
      return {
        id: row.id,
        author: sender,
        recipient: !to.agent && row.remote_agent ? { ...to, agent: row.remote_agent } : to,
        kind: row.kind,
        text: clipAtWord(row.text, 280),
        timestamp: row.timestamp,
        chatId: scope.chatId,
        worktreeId: scope.worktreeId,
        runId: row.run_id,
        threadId: row.thread_id ?? row.id,
        replyTo: row.reply_to ?? null,
        outcome: row.outcome,
        order: { source: row.source, position: row.position }
      }
    }),
    nextBefore: oldest
      ? {
          timestamp: oldest.timestamp,
          source: oldest.source,
          position: oldest.position,
          id: oldest.id
        }
      : null
  }
}
