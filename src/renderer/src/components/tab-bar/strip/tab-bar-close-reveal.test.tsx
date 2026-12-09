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

  it('computes continuous reversible 2-stage sidebar frames and caps short/folded module height', async () => {
    const {
      SIDEBAR_PHASE_SPLIT,
      computeSidebarContentHeight,
      computeSidebarRowTranslateY,
      computeSidebarTwoStageFrame
    } = await import('../../../app-shell/chrome/sidebar-two-stage-geometry')

    // Short/dual-folded modules below rail bottom (180 <= 48 + 192) must keep actual module height (132), never inflating to railHeight (192).
    expect(computeSidebarContentHeight([180], 820, 192)).toBe(132)
    expect(computeSidebarContentHeight([], 820, 192)).toBe(192)
    expect(computeSidebarContentHeight([106, 758], 820, 192)).toBe(710)
    expect(computeSidebarContentHeight([999], 820, 192)).toBe(764)

    const metrics = {
      expandedW: 260,
      outlineRectW: 260,
      outlineRectH: 820,
      shellH: 772,
      railH: 192,
      contentH: 710,
      openX: 224,
      openY: 8,
      railItemX: 11,
      railItemY: 51,
      rollDeg: -770,
      searchLeft: 80,
      searchWidth: 138,
      dpr: 2
    }

    // Vertical phase (0 < p <= 0.45): real modules are visible & progressively revealed top-to-bottom.
    const f0 = computeSidebarTwoStageFrame(0, metrics)
    const f22 = computeSidebarTwoStageFrame(0.225, metrics)
    const f45Minus = computeSidebarTwoStageFrame(SIDEBAR_PHASE_SPLIT - 0.0005, metrics)
    const f45 = computeSidebarTwoStageFrame(SIDEBAR_PHASE_SPLIT, metrics)
    const f45Plus = computeSidebarTwoStageFrame(SIDEBAR_PHASE_SPLIT + 0.0005, metrics)
    const f100 = computeSidebarTwoStageFrame(1, metrics)

    expect(f0.stageVisible).toBe(false)
    expect(f0.ySplit).toBe(0)
    expect(f22.stageVisible).toBe(true)
    expect(f22.shellWidth).toBe(44)
    expect(f22.ySplit).toBeGreaterThan(0)
    expect(f22.ySplit).toBeLessThan(f22.curH)
    expect(f22.outlineTopInset).toBeCloseTo(48 + f22.ySplit, 4)
    expect(f22.stageBottomRadius).toBe(0)
    expect(f22.outlineTopRadius).toBe(0)
    expect(f22.botsHeaderLeftClip).toBeGreaterThanOrEqual(32)

    // Short module (contentH = 168 < railH = 192): ySplit never exceeds contentH and lower outline closes with zero dangling gap.
    const shortMetrics = { ...metrics, contentH: 168 }
    for (const p of [0.05, 0.15, 0.25, 0.35, 0.42, 0.449]) {
      const sf = computeSidebarTwoStageFrame(p, shortMetrics)
      expect(sf.ySplit).toBeLessThanOrEqual(shortMetrics.contentH + 0.5)
      if (sf.outlineVisible) {
        expect(sf.curH - sf.ySplit).toBeGreaterThanOrEqual(2)
        expect(sf.outlineTopInset).toBeCloseTo(48 + sf.ySplit, 4)
      } else {
        expect(sf.ySplit).toBe(sf.curH)
      }
    }

    // C0 continuity across p = 0.45 threshold (no width, clip, toggle, or row jump).
    expect(Math.abs(f45Plus.shellWidth - f45Minus.shellWidth)).toBeLessThan(1.5)
    expect(Math.abs(f45Plus.stageBottomInset - f45Minus.stageBottomInset)).toBeLessThan(1.5)
    expect(Math.abs(f45Plus.toggleX - f45Minus.toggleX)).toBeLessThan(1.5)
    expect(Math.abs(f45Plus.toggleY - f45Minus.toggleY)).toBeLessThan(0.5)
    expect(f45.outlineVisible).toBe(false)
    expect(f45.railVisible).toBe(false)
    expect(f100.shellWidth).toBe(260)
    expect(f100.stageBottomInset).toBe(0)
    expect(f100.searchRightClip).toBe(0)
    expect(f100.botsHeaderLeftClip).toBe(0)

    // Deterministic row translateY: stays -12px at p=0 (no early snap-back), continuous across 0.45, 0px at p=1.
    expect(computeSidebarRowTranslateY(0, 10, 0)).toBe(-12)
    expect(computeSidebarRowTranslateY(9, 10, 0)).toBe(-12)
    expect(computeSidebarRowTranslateY(0, 10, 1)).toBe(0)
    expect(computeSidebarRowTranslateY(9, 10, 1)).toBe(0)
    for (let i = 0; i < 10; i += 1) {
      const before = computeSidebarRowTranslateY(i, 10, SIDEBAR_PHASE_SPLIT - 0.001)
      const after = computeSidebarRowTranslateY(i, 10, SIDEBAR_PHASE_SPLIT + 0.001)
      expect(Math.abs(after - before)).toBeLessThan(0.2)
    }
  })

  it('drives a real LeftSidebarTwoStageController instance monotonically across 0.45 reversals without resetting', async () => {
    const { createLeftSidebarTwoStageController } =
      await import('../../../app-shell/chrome/sidebar-two-stage-motion')
    const { isSidebarAnimationInFlight } =
      await import('../../../app-shell/chrome/sidebar-animation-flight')

    let nowMs = 1000
    const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => nowMs)
    const rafQueue = new Map<number, FrameRequestCallback>()
    let nextRafId = 1
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      rafQueue.delete(id)
    })
    const flushFrame = (timestamp: number): void => {
      nowMs = timestamp
      const entries = Array.from(rafQueue.entries())
      rafQueue.clear()
      for (const [, cb] of entries) {
        cb(timestamp)
      }
    }

    const col = document.createElement('div')
    const shell = document.createElement('div')
    shell.setAttribute('data-sidebar-content-shell', '')
    const stage = document.createElement('div')
    stage.setAttribute('data-sidebar-motion-stage', '')
    const row = document.createElement('div')
    row.setAttribute('data-sidebar-section-header', '')
    stage.appendChild(row)
    shell.appendChild(stage)
    const outline = document.createElement('div')
    outline.setAttribute('data-sidebar-glass-outline', '')
    col.appendChild(outline)
    col.appendChild(shell)
    document.body.appendChild(col)

    col.getBoundingClientRect = () => new DOMRect(0, 0, 260, 820)
    shell.getBoundingClientRect = () => new DOMRect(0, 48, 44, 772)
    outline.getBoundingClientRect = () => new DOMRect(0, 0, 260, 820)
    row.getBoundingClientRect = () => new DOMRect(10, 52, 240, 28)

    try {
      const controller = createLeftSidebarTwoStageController(col, false)
      controller.transitionTo(true, 260)
      expect(isSidebarAnimationInFlight()).toBe(true)

      // Out-of-order first rAF timestamp earlier than startTime must clamp raw to 0 (no backward step).
      flushFrame(995)
      expect(Number.parseFloat(shell.style.width)).toBe(44)
      expect(Number.parseFloat(row.style.translate.split(' ')[1])).toBeCloseTo(-12, 2)

      // Advance past p = 0.45 into horizontal phase (~p = 0.58 at 255ms / 440ms).
      flushFrame(1255)
      const widthAtRev1 = Number.parseFloat(shell.style.width)
      const rowYAtRev1 = Number.parseFloat(row.style.translate.split(' ')[1])
      expect(widthAtRev1).toBeGreaterThan(80)
      expect(widthAtRev1).toBeLessThan(260)

      // Reverse to collapse mid-flight: must preserve exact in-flight width/row without snapping to 260 or 44.
      controller.transitionTo(false, 260)
      expect(Number.parseFloat(shell.style.width)).toBeCloseTo(widthAtRev1, 2)
      expect(Number.parseFloat(row.style.translate.split(' ')[1])).toBeCloseTo(rowYAtRev1, 2)

      // Advance across 0.45 back into vertical phase (~p = 0.25).
      flushFrame(1400)
      const widthAtRev2 = Number.parseFloat(shell.style.width)
      const rowYAtRev2 = Number.parseFloat(row.style.translate.split(' ')[1])
      expect(widthAtRev2).toBe(44)
      expect(rowYAtRev2).toBeLessThan(rowYAtRev1)

      // Reverse back to expand: row translateY must move monotonically toward 0 with zero backward dip.
      controller.transitionTo(true, 260)
      const rowYAtRev2Start = Number.parseFloat(row.style.translate.split(' ')[1])
      expect(rowYAtRev2Start).toBeCloseTo(rowYAtRev2, 2)
      flushFrame(1400)
      expect(Number.parseFloat(row.style.translate.split(' ')[1])).toBeGreaterThanOrEqual(
        rowYAtRev2Start
      )
      flushFrame(1460)
      const rowYMid = Number.parseFloat(row.style.translate.split(' ')[1])
      expect(rowYMid).toBeGreaterThan(rowYAtRev2Start)

      // Complete to p = 1.
      flushFrame(2000)
      expect(shell.style.width).toBe('260px')
      expect(isSidebarAnimationInFlight()).toBe(false)
    } finally {
      nowSpy.mockRestore()
      col.remove()
    }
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
