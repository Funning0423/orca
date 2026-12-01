import { useMemo } from 'react'
import { nativeChatSlotIndexOf } from '../../conversation/slots/native-chat-transcript-slot-selection'
import type { NativeChatTranscriptSlot } from '../../conversation/slots/native-chat-transcript-slots'
import type { NativeChatNavigationRequest } from '../../viewport/navigation/use-native-chat-transcript-navigation'
import {
  consolidateNativeChatSessionActivity,
  type NativeChatSessionActivityResult
} from './native-chat-session-activity'

/** Consolidate ordinary completed tool runs and remap navigation's revealIndex onto visible slots. */
export function useNativeChatSessionActivity(
  rawSlots: readonly NativeChatTranscriptSlot[],
  rawNavigationRequest: NativeChatNavigationRequest,
  enabled: boolean
): {
  activity: NativeChatSessionActivityResult
  slots: NativeChatTranscriptSlot[]
  navigationRequest: NativeChatNavigationRequest
} {
  const activity = useMemo(
    () =>
      consolidateNativeChatSessionActivity(rawSlots, {
        enabled,
        revealedDiff: rawNavigationRequest.revealedDiff
      }),
    [rawSlots, enabled, rawNavigationRequest.revealedDiff]
  )
  const slots = activity.visibleSlots
  const navigationRequest: NativeChatNavigationRequest = {
    ...rawNavigationRequest,
    revealIndex: nativeChatSlotIndexOf(
      slots,
      rawNavigationRequest.railJump?.messageId ?? rawNavigationRequest.revealedDiff?.messageId
    )
  }
  return { activity, slots, navigationRequest }
}
