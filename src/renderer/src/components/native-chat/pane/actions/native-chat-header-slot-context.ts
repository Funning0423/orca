import { createContext } from 'react'

export type NativeChatHeaderSlot = {
  slot: HTMLDivElement | null
  setSlot: (node: HTMLDivElement | null) => void
}

/** Lets a chat transcript portal quiet header controls (such as turn outline) beside pane actions. */
export const NativeChatHeaderSlotContext = createContext<NativeChatHeaderSlot | null>(null)
