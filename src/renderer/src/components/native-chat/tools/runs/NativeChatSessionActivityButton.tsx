import { memo, useContext, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { Layers, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import { recomputeOn } from '@/lib/recompute-on'
import { NativeChatHeaderSlotContext } from '../../pane/actions/native-chat-header-slot-context'
import { useNativeChatTranscriptInteractive } from '../../conversation/projection/NativeChatContextClearFade'
import type { NativeChatTaskListPredecessors } from '../../../../../../shared/native-chat/input/task-lists/native-chat-task-list-history'
import type { RuntimeFileOperationArgs } from '@/runtime/files/runtime-file-client-types'
import { NativeChatBotItemNoteRow } from '../../bot-items/NativeChatBotItemNoteRow'
import { NativeChatAgentMessageCard } from '../../messages/rows/NativeChatAgentMessageCard'
import { NativeChatToolRun } from './NativeChatToolRun'
import { nativeChatToolRunSentence } from './native-chat-tool-run-label'
import { useNativeChatWorkRun } from './use-native-chat-work-run'
import type {
  NativeChatSessionActivityEntry,
  NativeChatSessionActivityResult
} from './native-chat-session-activity'

const keepActivityInView = (): void => {}

function SessionActivityItem({
  entry,
  index,
  predecessors,
  runtimeContext,
  onJumpToTurn
}: {
  entry: NativeChatSessionActivityEntry
  index: number
  predecessors?: NativeChatTaskListPredecessors
  runtimeContext?: RuntimeFileOperationArgs | null
  onJumpToTurn?: (messageId: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const run = useNativeChatWorkRun(entry.kind === 'tool' ? entry.workRun : undefined, {
    revealedDiff: undefined,
    activeTurnIsWorking: false
  })
  const timeText =
    entry.timestamp !== null && !Number.isNaN(entry.timestamp)
      ? new Date(entry.timestamp).toLocaleTimeString(locale, {
          hour: 'numeric',
          minute: '2-digit'
        })
      : null
  const turnMessageId = entry.turnMessageId
  const turnLabel =
    entry.turnPromptLabel ??
    t('components.native-chat.sessionActivity.stepFallback', 'Step {{index}}', {
      index: index + 1
    })

  return (
    <div
      data-native-chat-session-activity-item={entry.id}
      className="flex flex-col gap-1 border-b border-border/60 px-3 py-2.5 last:border-b-0"
    >
      <div className="flex min-w-0 items-center gap-2 text-2xs text-muted-foreground">
        <span className="shrink-0 font-mono tabular-nums">{index + 1}</span>
        <div className="-mx-1 min-w-0 flex-1 truncate px-1">
          {turnMessageId && onJumpToTurn ? (
            <Button
              type="button"
              variant="link-muted"
              size="inlineText"
              className="max-w-full"
              onClick={() => onJumpToTurn(turnMessageId)}
            >
              <span className="truncate">{turnLabel}</span>
            </Button>
          ) : (
            <span>{turnLabel}</span>
          )}
        </div>
        {timeText ? <span className="shrink-0 tabular-nums">{timeText}</span> : null}
      </div>
      <div className="pl-2">
        {entry.kind === 'notice' ? (
          entry.messages.map((message) =>
            message.botItemNote ? (
              <NativeChatBotItemNoteRow
                key={message.id}
                note={message.botItemNote}
                timestamp={message.timestamp ?? undefined}
              />
            ) : message.from ? (
              <NativeChatAgentMessageCard
                key={message.id}
                message={message}
                from={message.from}
                runtimeContext={runtimeContext}
                onRefolded={keepActivityInView}
              />
            ) : null
          )
        ) : (
          <NativeChatToolRun
            blocks={run?.blocks ?? entry.blocks}
            asides={run?.asides}
            previousTodoWrite={predecessors?.todowrite}
            previousUpdatePlan={predecessors?.update_plan}
            followsProse={false}
            expandSignal={false}
            activeTurnIsWorking={false}
            trailing={false}
            disclosureId={`activity:${entry.id}`}
            runtimeContext={runtimeContext}
          />
        )}
      </div>
    </div>
  )
}

/** Unified expandable entry holding ordinary completed tool activity in chronological reading order. */
export const NativeChatSessionActivityButton = memo(function NativeChatSessionActivityButton({
  activity,
  taskListPredecessors,
  runtimeContext,
  onJumpToTurn,
  history,
  listEnabled = true
}: {
  activity: NativeChatSessionActivityResult
  taskListPredecessors: ReadonlyMap<string, NativeChatTaskListPredecessors>
  runtimeContext?: RuntimeFileOperationArgs | null
  onJumpToTurn?: (messageId: string) => void
  history?: { load: () => void; loading: boolean; failed: boolean }
  listEnabled?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  useUiLanguageRevision()
  const headerSlot = useContext(NativeChatHeaderSlotContext)
  const interactive = useNativeChatTranscriptInteractive()
  const [open, setOpen] = useState(false)
  const titleId = useId()

  const summary = recomputeOn([t, activity.allBlocks], () =>
    nativeChatToolRunSentence(activity.allBlocks, { live: false })
  )

  if (activity.entries.length === 0 && history === undefined) {
    return null
  }

  const label = t('components.native-chat.sessionActivity.label', 'Session activity')
  const buttonLabel = t('components.native-chat.sessionActivity.button', 'Activity')
  const count = activity.totalCallCount + activity.totalNoticeCount
  const countLabel =
    activity.totalNoticeCount > 0
      ? t('components.native-chat.sessionActivity.recordCount', '{{count}} activity records', {
          count,
          defaultValue_one: '{{count}} activity record'
        })
      : (summary ??
        t('components.native-chat.tool.callCount', '{{count}} tool calls', {
          count: activity.totalCallCount,
          defaultValue_one: '{{count}} tool call'
        }))
  const tooltipLabel = `${label} · ${countLabel}`
  const canOpen = listEnabled && interactive

  const handleJump = onJumpToTurn
    ? (messageId: string): void => {
        setOpen(false)
        onJumpToTurn(messageId)
      }
    : undefined

  const control = (
    <Popover open={open && canOpen} onOpenChange={(next) => setOpen(next && canOpen)}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost-muted-disclosure"
              size="toolbar"
              data-native-chat-session-activity-trigger=""
              aria-label={tooltipLabel}
              disabled={!canOpen}
              onClick={(event) => event.stopPropagation()}
            >
              <Layers className="size-4" strokeWidth={1.8} aria-hidden />
              <span>{buttonLabel}</span>
              <span className="tabular-nums opacity-75">{count}</span>
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={4}>
          {tooltipLabel}
        </TooltipContent>
      </Tooltip>
      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={6}
        wheelScroll
        className="w-[400px] max-w-[calc(100vw-2rem)]"
        aria-labelledby={titleId}
        data-native-chat-session-activity-panel=""
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex max-h-[420px] flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-border/70 px-3 py-2">
            <span id={titleId} className="text-xs font-medium text-popover-foreground">
              {label}
            </span>
            <span className="truncate text-2xs text-muted-foreground tabular-nums">
              {countLabel}
            </span>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost-muted"
              aria-label={t('components.native-chat.sessionActivity.close', 'Close activity')}
              onClick={() => setOpen(false)}
            >
              <X aria-hidden />
            </Button>
          </div>
          <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {history ? (
              <div className="flex items-center gap-2 border-b border-border/60 px-3 py-2">
                {history.failed ? (
                  <span role="alert" className="text-xs text-destructive">
                    {t(
                      'components.native-chat.loadEarlierFailed',
                      "Couldn't load earlier messages."
                    )}
                  </span>
                ) : null}
                <Button size="xs" variant="ghost" onClick={history.load} disabled={history.loading}>
                  {history.loading
                    ? t('components.native-chat.loadingEarlier', 'Loading…')
                    : history.failed
                      ? t('components.native-chat.loadEarlierRetry', 'Retry')
                      : t(
                          'components.native-chat.sessionActivity.loadEarlier',
                          'Load earlier activity'
                        )}
                </Button>
              </div>
            ) : null}
            {activity.entries.map((entry, index) => (
              <SessionActivityItem
                key={entry.id}
                entry={entry}
                index={index}
                predecessors={taskListPredecessors.get(entry.id)}
                runtimeContext={runtimeContext}
                onJumpToTurn={handleJump}
              />
            ))}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )

  if (headerSlot?.slot) {
    return createPortal(control, headerSlot.slot)
  }

  return <div className="pointer-events-auto absolute top-1 right-16 z-20">{control}</div>
})
