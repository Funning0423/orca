import { Activity, memo, Suspense, useCallback, useId, useLayoutEffect, useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import type { Tab, TabGroup } from '../../../../../../shared/workspace-layout/tab-groups/tab-types'
import { useAppStore } from '@/store'
import { useWindowBackdropActive } from '@/app-shell/appearance/window-backdrop'
import {
  structuredAgentSessionOwnerForTab,
  structuredAgentSessionTargetForHost
} from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { ActivityPortalContainer } from '@/components/ui/activity-portal-container'
import { RetainedPaneHost } from '../../../tab-group/retained-pane/RetainedPaneHost'
import { useChatTabPageMotion } from '../../../tab-group/use-chat-tab-page-motion'
import { NativeChatComposerEditorOwner } from '../../composer/editor/native-chat-composer-editor-owner'
import { NativeChatHostOutageOwner } from '../../host-access/native-chat-host-outage-owner'
import { NativeChatPaneLifetime } from '../ownership/native-chat-pane-lifetime'
import { isStructuredTab } from '../../../../../../shared/agent-session/view/structured-agent-session-tab'
import { NativeChatViewTabContext } from '../ownership/native-chat-view-memory'
import { chatViewRetention, useRetainedChatViewKey } from './native-chat-view-retention'
import { forgetChatLayer, reportChatLayerTabs } from './native-chat-closed-tab-release'

const NativeChatView = lazy(() => import('../../NativeChatView'))
const BotGroupChat = lazy(() =>
  import('../../../bots/BotGroupChat').then((module) => ({ default: module.BotGroupChat }))
)

type StructuredAgentSessionTab = Tab & {
  contentType: 'agent-session'
  agentSessionAgent: NonNullable<Tab['agentSessionAgent']>
}

const EMPTY_UNIFIED_TABS: readonly Tab[] = []
const EMPTY_GROUPS: readonly TabGroup[] = []
const EMPTY_TAB_ORDER: readonly string[] = []

type ChatPageProps = {
  leaving?: boolean
  staged?: boolean
  registerPage?: ReturnType<typeof useChatTabPageMotion>['registerPage']
  reportPageReady?: ReturnType<typeof useChatTabPageMotion>['reportPageReady']
}

function ChatTabPageReady({
  id,
  report
}: {
  id: string
  report: ChatPageProps['reportPageReady']
}): null {
  useLayoutEffect(() => report?.(id), [id, report])
  return null
}

const StructuredAgentSessionOverlaySlot = memo(function StructuredAgentSessionOverlaySlot({
  tab,
  groupId,
  isActive,
  isFocusedGroup,
  preparingHandoff,
  hasSplitGroups,
  leaving = false,
  staged = false,
  registerPage,
  reportPageReady,
  onFocusOwningGroup
}: {
  tab: StructuredAgentSessionTab
  groupId: string | undefined
  isActive: boolean
  isFocusedGroup: boolean
  preparingHandoff: boolean
  hasSplitGroups: boolean
  onFocusOwningGroup: ((groupId: string) => void) | undefined
} & ChatPageProps): React.JSX.Element | null {
  // Resolve from the tab’s recorded host because workspace ids can collide across hosts.
  const owner = useAppStore((state) => structuredAgentSessionOwnerForTab(state, tab))
  const target = useMemo(() => structuredAgentSessionTargetForHost(owner), [owner])
  const effectsConnected = isActive || preparingHandoff || leaving
  const visible = isActive && !staged
  const viewTab = useMemo(
    () => ({ tabId: tab.id, worktreeId: tab.worktreeId, conversation: `${owner}:${tab.entityId}` }),
    [tab.id, tab.worktreeId, owner, tab.entityId]
  )
  const backdropActive = useWindowBackdropActive()
  if (!target) {
    return null
  }
  return (
    <RetainedPaneHost
      groupId={groupId}
      isVisible={visible}
      paintWhileInactive={leaving || staged}
      pageId={tab.id}
      stagedPage={staged}
      registerPage={registerPage}
      // Why not over a backdrop: dimming the translucent chat also dims its text.
      dimmed={hasSplitGroups && !isFocusedGroup && !backdropActive}
      data-structured-agent-session-overlay-tab-id={tab.id}
      onFocusOwningGroup={onFocusOwningGroup}
    >
      <NativeChatViewTabContext value={viewTab}>
        <NativeChatPaneLifetime key={`${owner}:${tab.entityId}`} isVisible={effectsConnected}>
          <NativeChatHostOutageOwner target={target}>
            <NativeChatComposerEditorOwner>
              <ActivityPortalContainer visible={visible}>
                <Activity mode={effectsConnected ? 'visible' : 'hidden'}>
                  <Suspense fallback={null}>
                    <NativeChatView
                      mode="structured"
                      tabId={tab.id}
                      groupId={groupId}
                      sessionId={tab.entityId}
                      agent={tab.agentSessionAgent}
                      isVisible={visible}
                      isFocusedGroup={isFocusedGroup}
                      target={target}
                    />
                    <ChatTabPageReady id={tab.id} report={reportPageReady} />
                  </Suspense>
                </Activity>
              </ActivityPortalContainer>
            </NativeChatComposerEditorOwner>
          </NativeChatHostOutageOwner>
        </NativeChatPaneLifetime>
      </NativeChatViewTabContext>
    </RetainedPaneHost>
  )
})

/** A bot group's room: retained like a chat so switching tabs never remounts it. */
const RoomOverlaySlot = memo(function RoomOverlaySlot({
  tab,
  isActive,
  isFocusedGroup,
  hasSplitGroups,
  leaving,
  staged,
  registerPage,
  reportPageReady,
  onFocusOwningGroup
}: {
  tab: Tab
  isActive: boolean
  isFocusedGroup: boolean
  hasSplitGroups: boolean
  onFocusOwningGroup: (groupId: string) => void
} & ChatPageProps): React.JSX.Element {
  const backdropActive = useWindowBackdropActive()
  const visible = isActive && !staged
  return (
    <RetainedPaneHost
      groupId={tab.groupId}
      isVisible={visible}
      paintWhileInactive={leaving || staged}
      pageId={tab.id}
      stagedPage={staged}
      registerPage={registerPage}
      dimmed={hasSplitGroups && !isFocusedGroup && !backdropActive}
      data-room-overlay-tab-id={tab.id}
      onFocusOwningGroup={onFocusOwningGroup}
    >
      <Suspense fallback={null}>
        <BotGroupChat
          roomId={tab.entityId}
          tabId={tab.id}
          isVisible={visible}
          isFocusedGroup={isFocusedGroup}
        />
        <ChatTabPageReady id={tab.id} report={reportPageReady} />
      </Suspense>
    </RetainedPaneHost>
  )
})

const StructuredAgentSessionPaneOverlayLayer = memo(
  function StructuredAgentSessionPaneOverlayLayer({
    worktreeId,
    isWorktreeActive,
    animateTabPages = false
  }: {
    worktreeId: string
    isWorktreeActive: boolean
    animateTabPages?: boolean
  }): React.JSX.Element {
    const { unifiedTabs, groups, activeGroupId, preparingHandoff } = useAppStore(
      useShallow((state) => ({
        unifiedTabs: state.unifiedTabsByWorktree[worktreeId] ?? EMPTY_UNIFIED_TABS,
        groups: state.groupsByWorktree[worktreeId] ?? EMPTY_GROUPS,
        activeGroupId: state.activeGroupIdByWorktree[worktreeId],
        preparingHandoff: Boolean(
          state.activeView === 'terminal' &&
          state.activePendingCreationId &&
          state.pendingWorktreeCreations[state.activePendingCreationId]?.worktreeId ===
            worktreeId &&
          state.pendingWorktreeCreations[state.activePendingCreationId]?.chatInputHandedOff
        )
      }))
    )
    const focusGroup = useAppStore((state) => state.focusGroup)
    const focusOwningGroup = useCallback(
      (groupId: string) => focusGroup(worktreeId, groupId),
      [focusGroup, worktreeId]
    )
    const groupActiveTabById = useMemo(
      () => new Map(groups.map((group) => [group.id, group.activeTabId] as const)),
      [groups]
    )
    const structuredTabs = useMemo(
      () => unifiedTabs.filter((tab): tab is StructuredAgentSessionTab => isStructuredTab(tab)),
      [unifiedTabs]
    )
    const roomTabs = useMemo(
      () => unifiedTabs.filter((tab) => tab.contentType === 'room'),
      [unifiedTabs]
    )
    const chatTabOrder = useMemo(() => {
      if (!animateTabPages || !isWorktreeActive || groups.length !== 1 || !groups[0]) {
        return EMPTY_TAB_ORDER
      }
      const chatIds = new Set([...structuredTabs, ...roomTabs].map((tab) => tab.id))
      return groups[0].tabOrder.filter((id) => chatIds.has(id))
    }, [animateTabPages, groups, isWorktreeActive, roomTabs, structuredTabs])
    const selectedId = groups[0]?.activeTabId ?? null
    const activePageId = selectedId && chatTabOrder.includes(selectedId) ? selectedId : null
    const canTransition = useCallback(
      (from: string, to: string) => {
        const state = useAppStore.getState()
        const tabs = state.unifiedTabsByWorktree[worktreeId] ?? EMPTY_UNIFIED_TABS
        const isChat = (id: string) =>
          tabs.some((tab) => tab.id === id && (isStructuredTab(tab) || tab.contentType === 'room'))
        return from !== to && isChat(from) && isChat(to)
      },
      [worktreeId]
    )
    const motionGroupId =
      animateTabPages && isWorktreeActive && groups.length === 1 ? groups[0]?.id : undefined
    const { heldIds, stagedId, registerPage, reportPageReady } = useChatTabPageMotion({
      groupId: motionGroupId,
      activeId: activePageId,
      tabOrder: chatTabOrder,
      canTransition
    })
    const pageRegistration = motionGroupId ? registerPage : undefined
    const isActive = (tab: Tab) =>
      Boolean(isWorktreeActive && groupActiveTabById.get(tab.groupId) === tab.id)
    const layerId = useId()
    const tabIndexById = useMemo(
      () => new Map(structuredTabs.map((tab, index) => [tab.id, index] as const)),
      [structuredTabs]
    )
    // Why: walk groups and the few retained chats, not every tab: an eviction re-renders background layers.
    const shownKey =
      isWorktreeActive || preparingHandoff
        ? groups
            .map((group) => group.activeTabId)
            .filter((id): id is string => id !== null && tabIndexById.has(id))
            .join('\n')
        : ''
    useLayoutEffect(() => {
      chatViewRetention.show(layerId, shownKey ? shownKey.split('\n') : [])
    }, [layerId, shownKey])
    useLayoutEffect(() => () => chatViewRetention.show(layerId, []), [layerId])
    // Keyed by the ids, so a tab's title or status change doesn't resubscribe every owned tab.
    const ownedKey = structuredTabs.map((tab) => tab.id).join('\n')
    const ownedTabIds = useMemo(() => new Set(ownedKey ? ownedKey.split('\n') : []), [ownedKey])
    useLayoutEffect(() => {
      reportChatLayerTabs(layerId, worktreeId, ownedTabIds)
    }, [layerId, ownedTabIds, worktreeId])
    // A removed workspace unmounts its layer without a tab-set change.
    useLayoutEffect(() => () => forgetChatLayer(layerId, worktreeId), [layerId, worktreeId])
    // Why: only shown chats and a few recently shown ones stay mounted, so memory doesn't grow with chats visited.
    const retainedKey = useRetainedChatViewKey(ownedTabIds)
    const mountedTabs = [
      ...new Set([...shownKey.split('\n'), ...retainedKey.split('\n'), ...heldIds])
    ]
      .map((id) => tabIndexById.get(id))
      .filter((index): index is number => index !== undefined)
      .sort((a, b) => a - b)
      .map((index) => structuredTabs[index]!)

    return (
      <>
        {mountedTabs.map((tab) => (
          <StructuredAgentSessionOverlaySlot
            key={tab.id}
            tab={tab}
            groupId={tab.groupId}
            isActive={Boolean(isWorktreeActive && groupActiveTabById.get(tab.groupId) === tab.id)}
            preparingHandoff={preparingHandoff && groupActiveTabById.get(tab.groupId) === tab.id}
            isFocusedGroup={Boolean(
              isWorktreeActive &&
              groupActiveTabById.get(tab.groupId) === tab.id &&
              tab.groupId === activeGroupId
            )}
            hasSplitGroups={groups.length > 1}
            leaving={heldIds.includes(tab.id)}
            staged={stagedId === tab.id}
            registerPage={pageRegistration}
            reportPageReady={motionGroupId ? reportPageReady : undefined}
            onFocusOwningGroup={focusOwningGroup}
          />
        ))}
        {roomTabs.map((tab) => (
          <RoomOverlaySlot
            key={tab.id}
            tab={tab}
            isActive={isActive(tab)}
            isFocusedGroup={isActive(tab) && tab.groupId === activeGroupId}
            hasSplitGroups={groups.length > 1}
            leaving={heldIds.includes(tab.id)}
            staged={stagedId === tab.id}
            registerPage={pageRegistration}
            reportPageReady={motionGroupId ? reportPageReady : undefined}
            onFocusOwningGroup={focusOwningGroup}
          />
        ))}
      </>
    )
  }
)

export default StructuredAgentSessionPaneOverlayLayer
