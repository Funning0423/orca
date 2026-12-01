import React, { useEffect, useId } from 'react'
import { ChevronDown, Server } from 'lucide-react'
import { toast } from 'sonner'
import StatusIndicator from '@/components/sidebar/workspace-card/surface/StatusIndicator'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { openBotHome, openBotHomeTab, updateBot } from '@/lib/bot-catalog'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useBotUpNextUnseen } from '@/lib/bot-up-next-unseen'
import { cn } from '@/lib/class-names'
import { getWorktreeStatusLabel } from '@/lib/workspace/activity/worktree-status'
import type { Bot } from '../../../../shared/bot-types'
import type { BotChatTreeChat } from '../../../../shared/bots/bot-chat-tree'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import { botErrorMessage } from './bot-presentation'
import {
  botFoldLiveStatus,
  type BotWorkspaceLiveCounts
} from '../../../../shared/bots/bot-sidebar-workspaces'
import { BotAvatar } from './BotAvatar'
import { FOLD_TOGGLE_CLASS } from './BotChatRowControls'
import { botRowLineAge, BotRowLineView } from './BotRowActivityLine'
import { BotRowMenuFooter, BotRowMenuItems } from './BotRowContextMenu'
import { BotSidebarRow } from './BotSidebarRow'
import { revealBotHome } from './BotHoverNeedsYou'
import { BotHoverDetails, useBotRowDetails } from './BotHoverDetails'
import { usageLimitStopBadgeTip } from './BotUsageLimitMark'
import { BotUpNextCount } from './BotUpNextCount'
import { revealBotUpNext } from './bot-up-next-reveal'
import { setBotPurpose } from './bot-purpose-cache'
import { botSidebarEntryKey } from './bot-sidebar-entry-keys'
import { openBotChatTab } from './bot-session-open'

type BotRowFold = {
  folded: boolean
  total: number
  counts: BotWorkspaceLiveCounts
  onToggle: () => void
}

type BotRowProps = {
  bot: Bot
  home: FolderWorkspace
  homeChat?: BotChatTreeChat
  isActive: boolean
  onOpen: () => void
  /** The fold toggle for a bot with workspaces. */
  fold?: BotRowFold | null
  /** The Bots section's reorder: this row is where a drag starts. */
  dragHandle?: boolean
  beginRename?: boolean
  onBeginRenameConsumed?: () => void
}

export function BotRow({
  bot,
  home,
  homeChat,
  isActive,
  onOpen,
  fold = null,
  dragHandle = false,
  beginRename = false,
  onBeginRenameConsumed
}: BotRowProps): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const details = useBotRowDetails(bot, home)
  const { workspaceId, hostLabel, offline, description, line, limit, now } = details
  const status =
    homeChat?.live === 'needs-you'
      ? 'permission'
      : homeChat?.live === 'replying' && details.status !== 'permission'
        ? 'working'
        : details.status
  const isUnread = (home.isUnread || homeChat?.unread === true) && !offline
  const upNextNew = useBotUpNextUnseen(bot)
  const age = offline ? null : botRowLineAge(line, now)
  const hostPill = hostLabel ? <BotRowHostIcon label={hostLabel} /> : null
  // The Bots search matches purposes from what each listed row shows; it never reads SOUL.md.
  const purposeKey = botSidebarEntryKey(bot)
  useEffect(() => {
    setBotPurpose(purposeKey, description)
  }, [purposeKey, description])
  useEffect(() => () => setBotPurpose(purposeKey, null), [purposeKey])

  // Opening never unfolds; only the chevron folds. A double-click's second click renames, a held key repeats.
  const open = (event: { detail: number; repeat?: boolean }): void => {
    if (!(event.detail > 1 || event.repeat)) {
      void openBotFromSidebar(bot, onOpen)
    }
  }
  return (
    <BotSidebarRow
      avatar={<BotAvatar bot={bot} className="size-8 rounded-md text-sm" />}
      name={bot.name}
      workspaceId={workspaceId}
      hostId={bot.hostId}
      status={offline ? null : status}
      // The badge alone says it: its tip names the limit and when it resumes.
      stopTip={!offline && limit ? usageLimitStopBadgeTip(t, limit.stop, now, intlLocale) : null}
      isUnread={isUnread}
      isActive={isActive}
      expanded={fold ? !fold.folded : undefined}
      dimmed={bot.paused || offline}
      actionsDisabled={offline}
      dragHandle={dragHandle}
      beginRename={beginRename}
      onBeginRenameConsumed={onBeginRenameConsumed}
      onOpen={open}
      onRename={async (name) => {
        try {
          await updateBot(bot, { name })
        } catch (error) {
          throw new Error(botErrorMessage(error))
        }
      }}
      age={age}
      hideAge
      line={
        line || description || fold || upNextNew > 0 || hostPill || offline ? (
          <BotRowLineView
            line={line}
            fallback={description}
            unread={isUnread}
            now={now}
            disconnected={offline}
            leading={hostPill}
            trailing={
              upNextNew > 0 && !offline ? (
                <BotUpNextCount
                  count={upNextNew}
                  quiet={line?.kind === 'needYouElsewhere' || status === 'permission'}
                  onReveal={() => {
                    if (openBotHome(bot)) {
                      onOpen()
                      revealBotUpNext(bot.id)
                    }
                  }}
                />
              ) : null
            }
          />
        ) : null
      }
      trailing={
        fold ? (
          <BotRowFoldToggle
            botName={bot.name}
            fold={fold}
            working={!offline && status === 'working'}
            lineAnnouncesAttention={line?.kind === 'needYouElsewhere' || status === 'permission'}
          />
        ) : null
      }
      hoverDetails={(keyboardFocus) => (
        <BotHoverDetails
          bot={bot}
          details={details}
          showHostOnFocus={keyboardFocus}
          onOpenHome={() => openBotHomePanelFromSidebar(bot, onOpen)}
        />
      )}
      menuItems={<BotRowMenuItems bot={bot} home={home} offline={offline} />}
      menuFooter={<BotRowMenuFooter bot={bot} offline={offline} />}
    />
  )
}

export async function openBotFromSidebar(bot: Bot, onOpened: () => void): Promise<boolean> {
  const opened = await (
    bot.chatSessionId ? openBotChatTab(bot, bot.chatSessionId) : openBotHomeTab(bot)
  ).catch((error: unknown) => {
    toast.error(botErrorMessage(error))
    return false
  })
  if (!opened) {
    return false
  }
  onOpened()
  return true
}

export function openBotHomePanelFromSidebar(bot: Bot, onOpened: () => void): void {
  if (openBotHome(bot)) {
    onOpened()
    revealBotHome()
  }
}

/** A paired server's bot: a glyph on its second line, the server's name in its tooltip, so the
 *  line keeps its width for what the bot is doing. */
function BotRowHostIcon({ label }: { label: string }): React.JSX.Element {
  const t = useTranslate()
  const tip = t('bots.row.runsOn', 'Runs on {{host}}', { host: label })
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span role="img" aria-label={tip} className="flex shrink-0 items-center">
          <Server className="size-3" aria-hidden="true" />
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom">{tip}</TooltipContent>
    </Tooltip>
  )
}

function BotRowFoldToggle({
  botName,
  fold,
  working,
  lineAnnouncesAttention = false
}: {
  botName: string
  fold: BotRowFold
  /** The bot itself is working: the row's working mark sits here, on the strip. */
  working: boolean
  /** True when the row's second line already states pending attention, preventing duplicate marks. */
  lineAnnouncesAttention?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const statusId = useId()
  const { folded, counts } = fold
  const live = folded ? botFoldLiveStatus(counts) : null
  // One mark: avoid repeating a permission glyph when the second line already spells out pending items.
  const rawMark = live === 'permission' ? live : working ? 'working' : live
  const mark = rawMark === 'permission' && lineAnnouncesAttention ? null : rawMark
  const label = folded
    ? t('bots.chats.unfold', 'Unfold {{name}}', { name: botName })
    : t('bots.chats.fold', 'Fold {{name}}', { name: botName })
  return (
    // Keep the fold target compact when no live mark sits beside it so long Bot names get more room.
    <button
      type="button"
      className={cn(
        FOLD_TOGGLE_CLASS,
        '-mt-1.25 -mr-1.5 -mb-1.25 gap-0.5 self-stretch rounded-none text-xs tabular-nums',
        mark ? 'min-w-9 px-1.5' : 'min-w-6 px-1',
        'focus-visible:ring-2 focus-visible:ring-inset'
      )}
      aria-label={label}
      aria-describedby={mark === 'working' ? statusId : undefined}
      aria-expanded={!folded}
      onClick={(event) => {
        event.stopPropagation()
        fold.onToggle()
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      {mark === 'working' ? (
        <span id={statusId} className="sr-only">
          {getWorktreeStatusLabel(mark)}
        </span>
      ) : null}
      {mark ? (
        <span className="flex items-center">
          <StatusIndicator status={mark} showTooltip={false} />
        </span>
      ) : null}
      <span className="flex size-4 items-center justify-center">
        <ChevronDown
          className={cn(
            'size-3.5 transition-[transform,opacity] duration-150',
            folded && '-rotate-90',
            "can-hover:opacity-0 group-hover/bot-row:opacity-100 [[class~='group/bot-row']:has(:focus-visible)_&]:opacity-100"
          )}
        />
      </span>
    </button>
  )
}
