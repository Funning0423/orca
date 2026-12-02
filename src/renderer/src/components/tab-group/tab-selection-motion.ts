export const TAB_SELECTION_MOTION = {
  duration: 300,
  easing: 'cubic-bezier(0.35, 0, 0.25, 1)'
} as const

type ChatPageGate = {
  displayedId: string | null
  canTransition: (from: string, to: string) => boolean
}

const gates = new Map<string, ChatPageGate>()
const listeners = new Map<string, Set<() => void>>()

export function registerChatPageGate(
  groupId: string,
  canTransition: ChatPageGate['canTransition']
): () => void {
  const gate: ChatPageGate = { displayedId: null, canTransition }
  gates.set(groupId, gate)
  return () => {
    if (gates.get(groupId) === gate) {
      gates.delete(groupId)
      listeners.get(groupId)?.forEach((listener) => listener())
    }
  }
}

export function showChatTabPage(groupId: string, id: string | null): void {
  const gate = gates.get(groupId)
  if (gate && gate.displayedId !== id) {
    gate.displayedId = id
    listeners.get(groupId)?.forEach((listener) => listener())
  }
}

export function waitsForChatTabPage(groupId: string, from: string, to: string): boolean {
  const gate = gates.get(groupId)
  return !!gate && gate.displayedId !== to && gate.canTransition(from, to)
}

export function subscribeChatTabPage(groupId: string, listener: () => void): () => void {
  const groupListeners = listeners.get(groupId) ?? new Set()
  listeners.set(groupId, groupListeners)
  groupListeners.add(listener)
  return () => {
    groupListeners.delete(listener)
    if (groupListeners.size === 0) {
      listeners.delete(groupId)
    }
  }
}
