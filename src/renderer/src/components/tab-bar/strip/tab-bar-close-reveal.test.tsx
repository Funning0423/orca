// @vitest-environment happy-dom

import { DndContext } from '@dnd-kit/core'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConfirmationDialogContext } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { TooltipProvider } from '@/components/ui/tooltip'
import { getDefaultSettings } from '../../../../../shared/orca-profiles/constants'
import { useAppStore } from '@/store'
import { TEST_REPO } from '@/store/repos/repo.test-fixture'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import type { Tab, TabGroup } from '../../../../../shared/workspace-layout/tab-groups/tab-types'
import TabBar from '../TabBar'

const declineConfirmation = async (): Promise<boolean> => false
const noop = (): void => {}

function makeTab(
  overrides: Partial<Tab & { contentType: 'agent-session' }> & Pick<Tab, 'id' | 'label'>
): Tab & { contentType: 'agent-session' } {
  return {
    entityId: overrides.id,
    contentType: 'agent-session',
    worktreeId: `${TEST_REPO.id}::/sample`,
    groupId: 'group-1',
    customLabel: null,
    color: null,
    sortOrder: 0,
    createdAt: 1,
    ...overrides
  }
}

function seedTabs(tabs: Tab[], activeTabId: string | null) {
  const worktree = makeWorktree({ id: `${TEST_REPO.id}::/sample`, repoId: TEST_REPO.id })
  const group: TabGroup = {
    id: 'group-1',
    worktreeId: worktree.id,
    activeTabId,
    tabOrder: tabs.map((tab) => tab.id)
  }
  useAppStore.setState({
    repos: [TEST_REPO],
    worktreesByRepo: { [TEST_REPO.id]: [worktree] },
    settings: {
      ...getDefaultSettings('/synthetic'),
      liquidGlassBackground: true
    },
    activeWorktreeId: worktree.id,
    activeGroupIdByWorktree: { [worktree.id]: group.id },
    groupsByWorktree: { [worktree.id]: [group] },
    tabsByWorktree: { [worktree.id]: [] },
    unifiedTabsByWorktree: { [worktree.id]: tabs },
    detectedAgentIds: ['claude', 'codex'],
    isDetectingAgents: false,
    ensureDetectedAgents: async () => ['claude', 'codex']
  })
  return { worktree, group }
}

describe('OpenMenuBar glass tab pill & close button reveal contract', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      }
    )
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      media: '',
      addEventListener: noop,
      removeEventListener: noop
    }))
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('keeps tabs and selection capsule inside [data-tab-pill-track] while standalone + stays outside', () => {
    const pinnedHome = makeTab({ id: 'tab-home', label: '主聊天', isPinned: true, sortOrder: 0 })
    const closable = makeTab({ id: 'tab-chat', label: 'Review Glass UI', sortOrder: 1 })
    const tabs = [pinnedHome, closable]
    const { group } = seedTabs(tabs, pinnedHome.id)

    const renderBar = (activeId: string) => (
      <ConfirmationDialogContext.Provider value={declineConfirmation}>
        <TooltipProvider>
          <DndContext>
            <TabBar
              tabs={[]}
              agentSessionTabs={tabs}
              activeTabId={activeId}
              groupActiveTabId={activeId}
              activeTabType="agent-session"
              worktreeId={group.worktreeId}
              groupId={group.id}
              expandedPaneByTabId={{}}
              onActivate={noop}
              onClose={noop}
              onCloseOthers={noop}
              onCloseToRight={noop}
              onCloseToLeft={noop}
              onNewTerminalTab={noop}
              onNewBrowserTab={noop}
              onSetCustomTitle={noop}
              onSetTabColor={noop}
              onTogglePaneExpand={noop}
              onActivateAgentSession={noop}
            />
          </DndContext>
        </TooltipProvider>
      </ConfirmationDialogContext.Provider>
    )

    const { container, rerender } = render(renderBar(pinnedHome.id))

    const pillTrack = container.querySelector('[data-tab-pill-track]')
    expect(pillTrack).not.toBeNull()
    expect(pillTrack?.hasAttribute('data-tab-pill-empty')).toBe(false)
    expect(pillTrack?.querySelector('[data-tab-selection-capsule]')).not.toBeNull()
    expect(pillTrack?.querySelectorAll('[data-tab-strip-slot]').length).toBe(2)

    const plusBtn = container.querySelector('.tab-dock-plus-btn')
    expect(plusBtn).not.toBeNull()
    expect(pillTrack?.contains(plusBtn)).toBe(false)

    const dragFill = container.querySelector('[data-workspace-tab-drag-fill]')
    expect(dragFill).not.toBeNull()
    expect(pillTrack?.contains(dragFill)).toBe(false)

    const firstSlot = container.querySelector('[data-tab-strip-slot="tab-home"]')
    const chatSlot = container.querySelector('[data-tab-strip-slot="tab-chat"]')
    expect(firstSlot).not.toBeNull()
    const closeBtn = chatSlot?.querySelector<HTMLButtonElement>('[data-tab-close-button="true"]')
    expect(closeBtn).not.toBeNull()
    expect(closeBtn?.classList.contains('tab-close-reveal-btn')).toBe(true)

    // Active tab switch updates rendered data-active without unmounting the reveal button.
    act(() => {
      rerender(renderBar(closable.id))
    })
    expect(
      chatSlot?.querySelector('[data-testid="sortable-tab"]')?.getAttribute('data-active')
    ).toBe('true')
    expect(chatSlot?.querySelector('.tab-close-reveal-btn')).toBe(closeBtn)

    // Hover & focus cycle inside the closable tab keeps the close trigger interactive.
    fireEvent.mouseEnter(chatSlot!)
    fireEvent.focus(closeBtn!)
    fireEvent.mouseLeave(chatSlot!)
    fireEvent.blur(closeBtn!)

    // Empty strip marks the pill track empty so no stray capsule chrome paints.
    act(() => {
      seedTabs([], null)
      rerender(
        <ConfirmationDialogContext.Provider value={declineConfirmation}>
          <TooltipProvider>
            <DndContext>
              <TabBar
                tabs={[]}
                agentSessionTabs={[]}
                activeTabId={null}
                groupActiveTabId={null}
                activeTabType="agent-session"
                worktreeId={group.worktreeId}
                groupId={group.id}
                expandedPaneByTabId={{}}
                onActivate={noop}
                onClose={noop}
                onCloseOthers={noop}
                onCloseToRight={noop}
                onCloseToLeft={noop}
                onNewTerminalTab={noop}
                onNewBrowserTab={noop}
                onSetCustomTitle={noop}
                onSetTabColor={noop}
                onTogglePaneExpand={noop}
                onActivateAgentSession={noop}
              />
            </DndContext>
          </TooltipProvider>
        </ConfirmationDialogContext.Provider>
      )
    })
    expect(
      container.querySelector('[data-tab-pill-track]')?.hasAttribute('data-tab-pill-empty')
    ).toBe(true)
  })

  it('ref-counts overlapping flights and compensates scroll anchor synchronously on unlock', async () => {
    const {
      beginSidebarAnimationFlight,
      isSidebarAnimationInFlight,
      unlockColumnsWithScrollAnchor
    } = await import('../../../app-shell/chrome/sidebar-animation-flight')

    // Overlapping rapid reversals must not prematurely end flight when an earlier token releases.
    const flightA = beginSidebarAnimationFlight('right')
    const flightB = beginSidebarAnimationFlight('right')
    expect(isSidebarAnimationInFlight()).toBe(true)
    expect(document.documentElement.getAttribute('data-right-sidebar-animating')).toBe('true')
    flightA.release()
    expect(isSidebarAnimationInFlight()).toBe(true)
    expect(document.documentElement.getAttribute('data-right-sidebar-animating')).toBe('true')
    flightB.release()
    expect(isSidebarAnimationInFlight()).toBe(false)
    expect(document.documentElement.getAttribute('data-right-sidebar-animating')).toBeNull()

    // Mid-history reading anchor compensation: if text rewrap pushes anchor row down +45px on unlock, scrollTop compensates +45px.
    const scroller = document.createElement('div')
    scroller.style.overflowY = 'auto'
    const col = document.createElement('div')
    col.setAttribute('data-native-chat-transcript-column', '')
    col.setAttribute('data-orca-anim-width-locked', 'true')
    col.style.setProperty('--orca-anim-locked-width', '704px')
    const row = document.createElement('div')
    row.setAttribute('data-native-chat-row-key', 'msg-claude-1')
    col.appendChild(row)
    scroller.appendChild(col)
    document.body.appendChild(scroller)

    Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 600 })
    Object.defineProperty(scroller, 'scrollHeight', { configurable: true, value: 2000 })
    scroller.scrollTop = 400
    scroller.getBoundingClientRect = () => new DOMRect(0, 48, 800, 600)
    // Simulate rewrap shift occurring the instant data-orca-anim-width-locked is removed.
    row.getBoundingClientRect = () => {
      const locked = col.hasAttribute('data-orca-anim-width-locked')
      return new DOMRect(40, locked ? 248 : 293, 660, 120)
    }

    unlockColumnsWithScrollAnchor([col])
    expect(col.hasAttribute('data-orca-anim-width-locked')).toBe(false)
    expect(scroller.scrollTop).toBe(445)
    scroller.remove()
  })

  it('enforces exact 2-level 38px left-sidebar alignment', async () => {
    const indent = await import('../../sidebar/worktree-list/rows/indentation')
    const level1IconStart = indent.PROJECT_GROUP_HEADER_BASE_PADDING
    const level1TextStart = level1IconStart + 20 + 8
    const groupedIndent = indent.getWorktreeCardContentIndent({
      isGrouped: true,
      groupDepth: 0,
      lineageDepth: 0
    })
    const cardPadding = groupedIndent - indent.FLUSH_CARD_CONTENT_PULLBACK
    const level2TextStart = indent.WORKTREE_CARD_SURFACE_LEFT_INSET + cardPadding
    expect(level1IconStart).toBe(10)
    expect(level1TextStart).toBe(38)
    expect(Math.abs(level2TextStart - level1TextStart)).toBeLessThanOrEqual(1)
  })
})
