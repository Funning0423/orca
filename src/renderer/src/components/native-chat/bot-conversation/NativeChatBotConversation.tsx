import { useMemo } from 'react'
import { ArrowRight, CircleAlert, GitBranch } from 'lucide-react'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { BotAvatar } from '@/components/bots/BotAvatar'
import { Button } from '@/components/ui/button'
import { RepoMark } from '@/components/repo/RepoMark'
import { useBots } from '@/lib/bot-catalog'
import { cn } from '@/lib/class-names'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { getRuntimeTargetHostId } from '@/runtime/rpc/targets/runtime-client-target'
import type { Bot } from '../../../../../shared/bot-types'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type {
  BotConversationEvent,
  BotConversationParty
} from '../../../../../shared/orchestration/mailbox/bot-conversation-events'
import type { NativeChatMessage } from '../../../../../shared/native-chat/native-chat-types'
import { orchestrationMailNotice } from '../../../../../shared/agent-session/journal/agent-session-message-source'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { NativeChatTimedRow } from '../conversation/slots/native-chat-timed-rows'
import type { useNativeChatBotConversation } from './use-native-chat-bot-conversation'

function PartyAvatar({ party, bot }: { party: BotConversationParty; bot: Bot | undefined }) {
  return bot ? (
    <BotAvatar bot={bot} className="size-6 rounded-md" />
  ) : (
    <span
      className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-card"
      aria-hidden="true"
    >
      <AgentTypeIcon agentType={party.agent} size={14} />
    </span>
  )
}

function EventRow({ event, bots }: { event: BotConversationEvent; bots: readonly Bot[] }) {
  const t = useTranslate()
  const locale = useIntlLocale()
  const { author, recipient, kind, outcome, text, timestamp } = event
  const label = (party: BotConversationParty) =>
    party.name ?? party.agent ?? t('components.native-chat.botConversation.agent', 'Agent')
  const botFor = (party: BotConversationParty) =>
    bots.find((bot) => party.chatId && bot.chatSessionId === party.chatId)
  const failure = outcome === 'failed'
  const handoff = kind === 'handoff'
  const kindLabel = failure
    ? t('components.native-chat.botConversation.failed', 'Failed')
    : handoff
      ? t('components.native-chat.botConversation.handoff', 'Handoff')
      : kind === 'question'
        ? t('components.native-chat.botConversation.question', 'Question')
        : kind === 'result'
          ? t('components.native-chat.botConversation.result', 'Result')
          : null
  const date = new Date(timestamp)
  return (
    <article
      data-native-chat-bot-event={event.id}
      data-kind={kind}
      className={cn(
        'my-2 min-w-0 text-sm text-chat-foreground',
        (handoff || failure) && 'rounded-2xl border px-3.5 py-2.5',
        handoff && 'border-border/60 bg-card/75',
        failure && 'border-destructive/40 bg-destructive/8'
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
        <PartyAvatar party={author} bot={botFor(author)} />
        <span data-bot-conversation-author="" className="font-semibold leading-5">
          {label(author)}
        </span>
        <span
          data-bot-conversation-recipient-pill=""
          className="inline-flex min-w-0 items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-muted-foreground"
        >
          <ArrowRight className="size-3 shrink-0" aria-hidden="true" />
          <span className="sr-only">{t('components.native-chat.botConversation.to', 'To')}</span>
          <span className="truncate">{label(recipient)}</span>
        </span>
        {kindLabel ? (
          <span
            className={cn(
              'inline-flex items-center gap-1 text-muted-foreground',
              failure && 'font-semibold text-destructive'
            )}
          >
            {failure ? <CircleAlert className="size-3.5" aria-hidden="true" /> : null}
            {kindLabel}
          </span>
        ) : null}
        <time
          className="ms-auto text-2xs text-muted-foreground"
          dateTime={date.toISOString()}
          title={date.toLocaleString(locale)}
        >
          {date.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })}
        </time>
      </div>
      {text ? (
        <p className={cn('mt-1.5 wrap-anywhere', !handoff && !failure && 'ps-8')}>{text}</p>
      ) : null}
    </article>
  )
}

export function useNativeChatBotConversationRows(
  events: readonly BotConversationEvent[],
  messages: readonly NativeChatMessage[],
  target: RuntimeClientTarget
): readonly NativeChatTimedRow[] {
  const host = getRuntimeTargetHostId(target)
  const bots = useBots(events.length > 0)
  return useMemo(() => {
    if (!events.length) {
      return []
    }
    const onHost = bots.filter((bot) => bot.hostId === host)
    const journal = new Set<string>()
    for (const message of messages) {
      for (const row of [message, ...(message.mergedEvents ?? [])]) {
        for (const mail of orchestrationMailNotice(row.from)?.messages ?? []) {
          journal.add(mail.messageId)
        }
        if (row.agentStartDispatchId) {
          journal.add(`dispatch:${row.agentStartDispatchId}`)
        }
      }
    }
    return events
      .filter(({ id }) => !journal.has(id))
      .map((event): NativeChatTimedRow => ({
        key: `bot-conversation:${event.id}`,
        at: event.timestamp,
        showBeforeFirst: true,
        node: <EventRow event={event} bots={onHost} />
      }))
  }, [bots, events, host, messages])
}

export function NativeChatBotConversationHistory({
  feed,
  title,
  repo,
  branch
}: {
  feed: ReturnType<typeof useNativeChatBotConversation>
  title: string | undefined
  repo?: Repo
  branch?: string
}) {
  const t = useTranslate()
  if (!feed.events.length && !feed.loading && !feed.failed) {
    return null
  }
  const parties = new Map<string, BotConversationParty>()
  for (const { author, recipient } of feed.events) {
    parties.set(author.id, author)
    parties.set(recipient.id, recipient)
  }
  return (
    <>
      {parties.size ? (
        <header
          data-native-chat-bot-conversation=""
          className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/60 bg-card/75 px-4 py-3"
        >
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold">
              {title ?? t('components.native-chat.botConversation.title', 'Bot conversation')}
            </h2>
            {repo ? (
              <div className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                <RepoMark repo={repo} />
                <span className="truncate">{repo.displayName}</span>
                {branch ? (
                  <>
                    <GitBranch className="size-3 shrink-0" aria-hidden="true" />
                    <span className="truncate font-mono">{branch}</span>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
          <div
            className="flex flex-wrap gap-1"
            aria-label={t('components.native-chat.botConversation.participants', 'Participants')}
          >
            {[...parties.values()].map((party) => (
              <span key={party.id} title={party.name ?? party.agent}>
                <span className="sr-only">
                  {party.name ??
                    party.agent ??
                    t('components.native-chat.botConversation.agent', 'Agent')}
                </span>
                <PartyAvatar party={party} bot={undefined} />
              </span>
            ))}
          </div>
        </header>
      ) : null}
      {feed.loading ? (
        <span role="status" className="sr-only">
          {t('components.native-chat.botConversation.loading', 'Loading Bot messages')}
        </span>
      ) : null}
      {feed.failed ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
        >
          {t('components.native-chat.botConversation.unavailable', 'Bot messages are unavailable.')}
          <Button variant="ghost" size="sm" onClick={feed.retry}>
            {t('common.retry', 'Retry')}
          </Button>
        </div>
      ) : null}
      {feed.hasEarlier ? (
        <Button
          className="self-start"
          variant="ghost"
          size="sm"
          disabled={feed.loadingEarlier}
          onClick={feed.loadEarlier}
        >
          {feed.loadingEarlier
            ? t('components.native-chat.botConversation.loading', 'Loading Bot messages')
            : t('components.native-chat.botConversation.earlier', 'Load earlier Bot messages')}
        </Button>
      ) : null}
    </>
  )
}
