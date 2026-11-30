import { useEffect, useMemo, useRef, useState } from 'react'
import { readBotConversationEvents } from '@/lib/bot-conversation-events'
import { subscribeRuntimeRpc } from '@/runtime/rpc/subscriptions/runtime-rpc-subscribe'
import { RuntimeRpcCallError } from '@/runtime/rpc/calls/runtime-rpc-result'
import { isOrcaSessionId } from '../../../../../shared/agent-session/identity/orca-session-address'
import { isBotGroupMemberSession } from '../../../../../shared/bots/bot-group'
import type {
  BotConversationEvent,
  BotConversationEventPage
} from '../../../../../shared/orchestration/mailbox/bot-conversation-events'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

type Feed = BotConversationEventPage & { phase: 'loading' | 'ready' | 'error'; key: string }
const EMPTY: Feed = { key: '', phase: 'loading', events: [], nextBefore: null }

function compare(left: BotConversationEvent, right: BotConversationEvent): number {
  return (
    left.timestamp - right.timestamp ||
    left.order?.source - right.order?.source ||
    left.order?.position - right.order?.position ||
    0
  )
}

function mergePage(
  current: Feed,
  key: string,
  page: BotConversationEventPage,
  earlier: boolean
): Feed {
  const previous = current.key === key ? current : EMPTY
  const first = page.events[0]
  const joins = first && previous.events.some(({ id }) => id === first.id)
  // A fresh page owns the window it read. Preserve previously read rows below that boundary.
  const kept = earlier
    ? previous.events
    : joins && page.nextBefore
      ? previous.events.filter((event) => compare(event, first) < 0)
      : []
  const events = new Map(kept.map((event) => [event.id, event]))
  for (const event of page.events) {
    events.set(event.id, event)
  }
  return {
    key,
    phase: 'ready',
    events: [...events.values()].sort(compare),
    nextBefore: !earlier && kept.length ? previous.nextBefore : page.nextBefore
  }
}

function eventPage(frame: unknown): BotConversationEventPage | null {
  if (
    typeof frame === 'object' &&
    frame !== null &&
    'type' in frame &&
    frame.type === 'page' &&
    'page' in frame &&
    typeof frame.page === 'object' &&
    frame.page !== null &&
    'events' in frame.page &&
    Array.isArray(frame.page.events)
  ) {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the owning runtime writes a BotConversationEventPage on its `page` frame.
    return frame.page as BotConversationEventPage
  }
  return null
}

export function useNativeChatBotConversation(
  target: RuntimeClientTarget,
  chatId: string,
  visible: boolean
) {
  const environmentId = target.kind === 'environment' ? target.environmentId : null
  const transport = useMemo<RuntimeClientTarget>(
    () => (environmentId === null ? { kind: 'local' } : { kind: 'environment', environmentId }),
    [environmentId]
  )
  const active = visible && isOrcaSessionId(chatId) && !isBotGroupMemberSession(chatId)
  const key = `${environmentId ?? ''}\0${chatId}`
  const [state, setState] = useState(EMPTY)
  const [revision, setRevision] = useState(0)
  const [loadingEarlier, setLoadingEarlier] = useState(false)
  const earlierRead = useRef<AbortController | null>(null)
  const feed = state.key === key ? state : EMPTY

  useEffect(() => {
    if (!active) {
      return
    }
    const read = new AbortController()
    let live = false
    let stop: (() => void) | undefined
    const accept = (page: BotConversationEventPage) => {
      if (!read.signal.aborted) {
        setState((current) => mergePage(current, key, page, false))
      }
    }
    const failed = () => {
      if (!read.signal.aborted) {
        setState((current) => ({ ...(current.key === key ? current : EMPTY), key, phase: 'error' }))
      }
    }
    void readBotConversationEvents(transport, chatId, undefined, read.signal).then(
      (page) => {
        if (!live) {
          accept(page)
        }
      },
      (error: unknown) => {
        if (!live) {
          if (error instanceof RuntimeRpcCallError && error.code === 'method_not_found') {
            accept({ events: [], nextBefore: null })
          } else {
            failed()
          }
        }
      }
    )
    void subscribeRuntimeRpc(
      transport,
      'orchestration.botConversationSubscribe',
      { chatId },
      {
        onEvent: (frame) => {
          const page = eventPage(frame)
          if (page) {
            live = true
            accept(page)
          } else if (
            typeof frame === 'object' &&
            frame !== null &&
            'type' in frame &&
            (frame.type === 'unavailable' || frame.type === 'end') &&
            live
          ) {
            failed()
          }
        },
        onError: () => {
          if (live) {
            failed()
          }
        },
        onClose: () => {
          if (live) {
            failed()
          }
        }
      }
    )
      .then(({ unsubscribe }) => {
        if (read.signal.aborted) {
          unsubscribe()
        } else {
          stop = unsubscribe
        }
      })
      .catch(() => {
        if (live) {
          failed()
        }
      })
    return () => {
      read.abort()
      earlierRead.current?.abort()
      stop?.()
    }
  }, [active, chatId, key, revision, transport])

  const loadEarlier = () => {
    if (
      !active ||
      !feed.nextBefore ||
      (earlierRead.current && !earlierRead.current.signal.aborted)
    ) {
      return
    }
    const request = new AbortController()
    earlierRead.current = request
    setLoadingEarlier(true)
    void readBotConversationEvents(transport, chatId, feed.nextBefore, request.signal)
      .then(
        (page) => {
          if (!request.signal.aborted) {
            setState((current) =>
              current.key === key ? mergePage(current, key, page, true) : current
            )
          }
        },
        () => {
          if (!request.signal.aborted) {
            setState((current) => (current.key === key ? { ...current, phase: 'error' } : current))
          }
        }
      )
      .finally(() => {
        if (earlierRead.current === request) {
          earlierRead.current = null
          setLoadingEarlier(false)
        }
      })
  }
  return {
    events: feed.events,
    loading: active && feed.phase === 'loading',
    failed: active && feed.phase === 'error',
    hasEarlier: feed.nextBefore !== null,
    loadingEarlier,
    loadEarlier,
    retry: () => setRevision((value) => value + 1)
  }
}
