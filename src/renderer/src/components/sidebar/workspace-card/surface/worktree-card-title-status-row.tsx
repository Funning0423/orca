import React from 'react'
import { Activity } from 'lucide-react'
import { AgentQuestionIcon } from '@/components/agent/status/AgentQuestionIcon'
import { AgentWorkingSpinner } from '@/components/agent/status/AgentWorkingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import {
  WorktreeCardSlot,
  WorktreeCardStatusPill,
  WorktreeCardTitlePills
} from '../slots/WorktreeCardSlot'
import { WorktreeCardVmStateBadge } from './WorktreeCardVmStateBadge'
import { useWorktreeCardTitleStatus } from './worktree-card-title-status'

const OFFLINE_SLOT_SIGNAL = { kind: 'offline' } as const
const OWN_NEEDS_PILL = { kind: 'needs', count: 1 } as const
const OWN_FAILED_PILL = { kind: 'failed' } as const

/** The title row's right edge: live status (Needs you / Failed / VM state / working / offline) without passive clutter. */
export function WorktreeCardTitleStatus(): React.JSX.Element | null {
  const status = useWorktreeCardTitleStatus()
  const t = useTranslate()
  if (!status) {
    return null
  }
  if (!status.v2) {
    return status.offline ? (
      <WorktreeCardSlot signal={OFFLINE_SLOT_SIGNAL} now={0} />
    ) : (
      <WorktreeCardTitlePills
        exceptions={status.exceptions}
        resolveTargets={status.resolveTargets}
      />
    )
  }
  // Not a jump trigger: with no agent row to open, a click falls through to the card.
  const ownPill =
    status.ownAttention === null || status.exceptions.some((e) => e.kind === status.ownAttention)
      ? null
      : status.ownAttention === 'needs'
        ? OWN_NEEDS_PILL
        : OWN_FAILED_PILL
  const hasLoudPill =
    status.ownAttention !== null ||
    status.exceptions.some((e) => e.kind === 'needs' || e.kind === 'failed')
  const showLiveWorkInTimeSlot =
    status.showStatus &&
    !status.vmState &&
    !status.offline &&
    !hasLoudPill &&
    status.liveWork !== null
  const pendingPromptLabel = t('browserTab.pendingPrompt', 'Page is waiting for a response')
  const workingLabel = t('sidebar.cardSlot.working', 'Working')
  const monitoringLabel = t('sidebar.cardSlot.monitoring', 'Monitoring')
  return (
    <>
      {status.showStatus ? (
        <>
          {status.pendingBrowserPrompt ? (
            <span
              role="img"
              aria-label={pendingPromptLabel}
              title={pendingPromptLabel}
              className="inline-flex size-3.5 shrink-0 items-center justify-center"
            >
              <AgentQuestionIcon className="size-3.5 shrink-0" />
            </span>
          ) : null}
          {status.vmState ? (
            <WorktreeCardVmStateBadge
              state={status.vmState}
              failure={status.vmFailure}
              className="size-3.5 p-0"
            />
          ) : status.offline ? (
            <WorktreeCardSlot signal={OFFLINE_SLOT_SIGNAL} now={0} />
          ) : (
            <>
              {ownPill?.kind === 'needs' ? <WorktreeCardStatusPill signal={ownPill} /> : null}
              <WorktreeCardTitlePills
                exceptions={status.exceptions}
                resolveTargets={status.resolveTargets}
              />
              {ownPill?.kind === 'failed' ? <WorktreeCardStatusPill signal={ownPill} /> : null}
            </>
          )}
        </>
      ) : status.offline ? (
        // Why: a disconnected bot line hides live status but must still say it is offline.
        <WorktreeCardSlot signal={OFFLINE_SLOT_SIGNAL} now={0} />
      ) : null}
      {showLiveWorkInTimeSlot ? (
        <span
          role="img"
          aria-label={status.liveWork === 'working' ? workingLabel : monitoringLabel}
          title={status.liveWork === 'working' ? workingLabel : monitoringLabel}
          data-worktree-card-slot={status.liveWork}
          className="inline-flex shrink-0 items-center justify-end text-3xs leading-none"
        >
          {status.liveWork === 'working' ? (
            <AgentWorkingSpinner className="size-3 border-[1.75px] border-agent-working-text/25 border-t-agent-working-text motion-reduce:border-agent-working-text" />
          ) : (
            <Activity
              className="size-3 text-agent-working-text"
              strokeWidth={2.4}
              aria-hidden="true"
            />
          )}
        </span>
      ) : null}
    </>
  )
}
