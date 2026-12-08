// @vitest-environment happy-dom

import { readFileSync } from 'node:fs'
import path from 'node:path'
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

  it('preserves the OpenMenuBar close-button 300ms width expansion and 220ms scaleX reveal CSS contract', () => {
    const css = readFileSync(path.resolve(__dirname, '../../../assets/main.css'), 'utf8')

    // Slot expands +22px (144->166, 300->322) smoothly over 300ms ease-in-out on hover/focus-within.
    expect(css).toContain('min-width 300ms ease-in-out')
    expect(css).toContain('max-width 300ms ease-in-out')
    expect(css).toContain(
      "[data-tab-strip-slot]:has([data-tab-close-button='true']):is(:hover, :focus-within)"
    )
    expect(css).toContain('min-width: 166px;')
    expect(css).toContain('max-width: 322px;')

    // Close glyph unfolds via centered scaleX(0.05 -> 1) + opacity over 220ms ease-in-out, never display:none.
    expect(css).toContain('transform: scaleX(0.05);')
    expect(css).toContain('transform: scaleX(1);')
    expect(css).toContain('opacity 220ms ease-in-out')
    expect(css).toContain('transform 220ms ease-in-out')

    // Liquid glass ink-switch rule must NOT clobber width/transform transitions on .tab-close-reveal-btn.
    expect(css).toContain('button:not(.tab-close-reveal-btn)')
    expect(css).not.toMatch(/\.tab-close-reveal-btn\s*\{[^}]*display:\s*none/)

    // Module-bounded Dock magnification is active on [data-dock-magnify-item] with centered origin by default.
    expect(css).toContain('scale(var(--dock-scale, 1))')
    expect(css).toContain('transform-origin: center;')

    // Dark & adaptive light-ink glass icon buttons pair dark lifted hover surfaces with white ink (never white-on-white).
    expect(css).toContain(":root[data-liquid-glass-tabs-ink='light']")
    expect(css).toContain('background: rgb(50 54 66 / 0.88);')
    expect(css).toContain('[data-floating-right-sidebar-toggle]')
    expect(css).toContain('background: transparent;\n  color: rgb(255 255 255);')

    // Right sidebar glass styles stay attached across collapse so closing never flashes unstyled background.
    expect(css).not.toContain("[data-right-sidebar-shell]:is([data-right-sidebar-open='true']")

    // Collapsed left rail glass outline matches expanded module plates and morphs into absorbed module bounds.
    expect(css).toContain('--sidebar-absorb-top')
    expect(css).toContain('background: var(--sidebar-plate-module-bg);')

    // Overflow chevrons must never punch a blackout mask hole through the sliding selection capsule.
    expect(css).not.toContain('data-tab-capsule-overflow')
    expect(css).not.toContain('--tab-capsule-gap-start')
    expect(css).toContain(
      '[data-tab-pill-track] :is([data-tab-overflow-start], [data-tab-overflow-end])'
    )
    expect(css).toContain('background-color: transparent;')

    // Global Apple HIG tokens: unified >=60fps motion, soft focus rings, exact top-bar midline, and selection luminance ceiling.
    expect(css).toContain('--orca-motion-ease: cubic-bezier(0.22, 1, 0.36, 1);')
    expect(css).toContain('--orca-selection-bg:')
    expect(css).toContain('--orca-focus-ring:')
    expect(css).toContain('[data-orca-collapse]')
    expect(css).toContain('grid-template-rows: 0fr;')
    expect(css).toContain('calc((var(--app-header-height) - var(--chrome-pill-thickness)) / 2)')
    expect(css).not.toContain('outline: 1px solid currentColor;')
    expect(css).not.toContain('outline: 2px solid currentColor;')
    expect(css).not.toContain('--tab-capsule-bg: rgb(255 255 255 / 0.96);')
    expect(css).not.toContain('--sidebar-selection-bg: rgb(255 255 255 / 0.97);')
  })
})
