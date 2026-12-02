import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { usePrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'
import { registerChatPageGate, showChatTabPage, TAB_SELECTION_MOTION } from './tab-selection-motion'

type PageSelection = {
  activeId: string | null
  outgoingIds: string[]
  direction: number
}

export function useChatTabPageMotion({
  groupId,
  activeId,
  tabOrder,
  canTransition
}: {
  groupId: string | undefined
  activeId: string | null
  tabOrder: readonly string[]
  canTransition: (from: string, to: string) => boolean
}) {
  const reduced = usePrefersReducedMotion()
  const [selection, setSelection] = useState<PageSelection>({
    activeId,
    outgoingIds: [],
    direction: 0
  })
  const pages = useRef(new Map<string, HTMLDivElement>())
  const readyPages = useRef(new Set<string>())
  const pendingPage = useRef<{ id: string; reveal: () => void } | null>(null)
  const animations = useRef(new Map<string, Animation>())
  const registerPage = useCallback((id: string, page: HTMLDivElement | null) => {
    if (page) {
      pages.current.set(id, page)
    } else {
      pages.current.delete(id)
    }
  }, [])
  const reportPageReady = useCallback((id: string): (() => void) => {
    const ready = readyPages.current
    ready.add(id)
    if (pendingPage.current?.id === id) {
      pendingPage.current.reveal()
    }
    return () => {
      ready.delete(id)
    }
  }, [])
  const displayedId = selection.activeId
  const movingToAnotherChat =
    !reduced &&
    activeId !== null &&
    displayedId !== null &&
    activeId !== displayedId &&
    tabOrder.includes(activeId) &&
    tabOrder.includes(displayedId)
  const heldIds = reduced
    ? []
    : movingToAnotherChat
      ? [...selection.outgoingIds.filter((id) => id !== activeId), displayedId]
      : selection.outgoingIds
  const stagedId =
    movingToAnotherChat && !selection.outgoingIds.includes(activeId) ? activeId : null

  useLayoutEffect(() => {
    if (groupId) {
      return registerChatPageGate(groupId, canTransition)
    }
    return undefined
  }, [canTransition, groupId])

  useLayoutEffect(() => {
    if (displayedId === activeId && !reduced) {
      return
    }
    const commit = (animate: boolean): void => {
      setSelection((current) => {
        const from = current.activeId
        if (from === activeId && (!reduced || current.outgoingIds.length === 0)) {
          return current
        }
        const direction =
          animate && from && activeId
            ? Math.sign(tabOrder.indexOf(activeId) - tabOrder.indexOf(from))
            : 0
        return {
          activeId,
          direction,
          outgoingIds:
            direction && from ? [...current.outgoingIds.filter((id) => id !== activeId), from] : []
        }
      })
    }
    const incoming = activeId ? pages.current.get(activeId) : null
    if (!movingToAnotherChat || !activeId || !incoming || typeof incoming.animate !== 'function') {
      commit(false)
      return
    }
    if (readyPages.current.has(activeId)) {
      commit(true)
      return
    }
    const pending = { id: activeId, reveal: () => commit(true) }
    pendingPage.current = pending
    return () => {
      if (pendingPage.current === pending) {
        pendingPage.current = null
      }
    }
  }, [activeId, displayedId, movingToAnotherChat, reduced, tabOrder])

  useLayoutEffect(() => {
    const running = animations.current
    const ids = selection.activeId ? [...selection.outgoingIds, selection.activeId] : []
    const offsets = new Map<string, number>()
    for (const id of ids) {
      const page = pages.current.get(id)
      if (page && (id !== selection.activeId || running.has(id))) {
        offsets.set(id, Number.parseFloat(getComputedStyle(page).translate) || 0)
      }
    }
    for (const animation of running.values()) {
      animation.cancel()
    }
    running.clear()
    if (!selection.activeId || selection.outgoingIds.length === 0) {
      if (groupId) {
        showChatTabPage(groupId, selection.activeId)
      }
      return
    }

    const edge = Math.max(0, ...[...offsets.values()].map((x) => x * selection.direction))
    const arrival = offsets.get(selection.activeId) ?? (edge + 100) * selection.direction
    for (const id of ids) {
      const page = pages.current.get(id)
      if (!page || typeof page.animate !== 'function') {
        continue
      }
      const from = id === selection.activeId ? arrival : (offsets.get(id) ?? 0)
      const target = id === selection.activeId ? 0 : from - arrival
      running.set(
        id,
        page.animate([{ translate: `${from}%` }, { translate: `${target}%` }], {
          ...TAB_SELECTION_MOTION,
          fill: 'both'
        })
      )
    }
    if (groupId) {
      showChatTabPage(groupId, selection.activeId)
    }
    const activeAnimation = running.get(selection.activeId)
    const settle = (): void => {
      setSelection((current) => (current === selection ? { ...current, outgoingIds: [] } : current))
    }
    if (activeAnimation) {
      void activeAnimation.finished.then(settle, () => {})
    } else {
      settle()
    }
  }, [groupId, selection])

  useLayoutEffect(() => {
    const running = animations.current
    return () => {
      for (const animation of running.values()) {
        animation.cancel()
      }
      running.clear()
    }
  }, [])

  return { heldIds, stagedId, registerPage, reportPageReady }
}
