import { useId } from 'react'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { ClaudeIcon, OpenAIIcon } from '@/components/status-bar/accounts/provider-icons'
import type { SessionOptionDescriptor } from '../../../../../../shared/native-chat/input/native-chat-session-options'
import {
  nativeChatModelPillLabel,
  selectedNativeChatChoice
} from '../../../../../../shared/native-chat/input/session-options/native-chat-session-option-labels'
import { sayNativeChatSessionOptionTranslated } from '../../session/options/controls/native-chat-session-option-labels-text'
import type { BotChatIdentity } from '../../../bots/use-bot-chat-identity'
import type { TerminalAgent } from '../../../../../../shared/agent-status/identity/terminal-agent'

/** Reads the human-readable active model name from a structured session's live option snapshot. */
export function resolveActiveSessionModelLabel(
  optionSnapshot: readonly SessionOptionDescriptor[]
): string | undefined {
  const modelOption = optionSnapshot.find((option) => option.id === 'model')
  if (!modelOption || modelOption.valueSource === 'unknown') {
    return undefined
  }
  return selectedNativeChatChoice(modelOption)
    ? nativeChatModelPillLabel(modelOption, sayNativeChatSessionOptionTranslated)
    : undefined
}

function GeminiSparkleIcon({ size = 14 }: { size?: number }): React.JSX.Element {
  const gradientId = useId()
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient
          id={gradientId}
          x1="3"
          y1="3"
          x2="21"
          y2="21"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="var(--color-git-graph-lane-4)" />
          <stop offset="48%" stopColor="var(--color-git-graph-ref)" />
          <stop offset="100%" stopColor="var(--color-callout-important)" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.2C13.3 7.8 16.2 10.7 21.8 12C16.2 13.3 13.3 16.2 12 21.8C10.7 16.2 7.8 13.3 2.2 12C7.8 10.7 10.7 7.8 12 2.2Z"
        fill={`url(#${gradientId})`}
      />
    </svg>
  )
}

function SpeakerModelIcon({
  agent,
  modelLabel
}: {
  agent?: TerminalAgent | null
  modelLabel?: string
}): React.JSX.Element {
  const normalized = (modelLabel ?? '').toLowerCase()
  if (normalized.includes('gemini')) {
    return <GeminiSparkleIcon size={14} />
  }
  if (normalized.includes('claude')) {
    return <ClaudeIcon size={14} />
  }
  if (/\b(gpt|codex|o1|o3|o4)\b/i.test(normalized)) {
    return <OpenAIIcon size={14} />
  }
  return <AgentIcon agent={agent} size={14} />
}

/** Flush-left chatroom speaker header showing the active model's icon and name with zero body indent. */
export function NativeChatSpeakerHeader({
  agent,
  modelLabel,
  agentName,
  turnBot
}: {
  agent?: TerminalAgent | null
  modelLabel?: string
  agentName?: string
  turnBot?: BotChatIdentity | null
}): React.JSX.Element | null {
  const primaryLabel = modelLabel?.trim() || agentName?.trim() || turnBot?.name?.trim()
  if (!primaryLabel) {
    return null
  }
  const botSuffix =
    turnBot?.name && turnBot.name.trim().toLowerCase() !== primaryLabel.toLowerCase()
      ? turnBot.name.trim()
      : null

  return (
    <div data-native-chat-speaker-header="" className="mb-1.5 flex items-center gap-2 select-none">
      <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-[6px] bg-chat-foreground/[0.06]">
        <SpeakerModelIcon agent={agent} modelLabel={modelLabel} />
      </span>
      <span className="truncate text-xs font-semibold leading-5 tracking-[-0.01em] text-chat-foreground-strong">
        {primaryLabel}
      </span>
      {botSuffix ? (
        <span className="truncate text-2xs font-normal leading-5 text-chat-foreground-faint">
          · {botSuffix}
        </span>
      ) : null}
    </div>
  )
}
