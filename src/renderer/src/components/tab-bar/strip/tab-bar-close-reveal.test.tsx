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

    // Slot expands cleanly on hover/focus-within for the push-right close button without bloating short tabs to 166px.
    expect(css).toContain('min-width 300ms ease-in-out')
    expect(css).toContain('max-width 300ms ease-in-out')
    expect(css).toContain(
      "[data-tab-strip-slot]:has([data-tab-close-button='true']):is(:hover, :focus-within)"
    )
    expect(css).toContain('max-width: 262px;')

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

    // Collapsed left rail glass outline shares module plates and uses concentric 3px vertical inset.
    expect(css).toContain('--orca-rail-vertical-padding: var(--orca-pill-inset);')
    expect(css).toContain('background: var(--sidebar-plate-module-bg);')

    // Pseudo-elements (::after) must be standalone selectors (never inside :is(...)) so backdrop-filter actually pauses mid-flight.
    expect(css).not.toMatch(/:is\([^)]*::after/)
    expect(css).toContain('[data-sidebar-bots-split]::after,')
    expect(css).toContain('[data-sidebar-projects-module]::after,')
    expect(css).toContain(
      "[data-native-chat-transcript-column][data-orca-anim-width-locked='true']"
    )

    // Overflow chevrons must never punch a blackout mask hole through the sliding selection capsule.
    expect(css).not.toContain('data-tab-capsule-overflow')
    expect(css).not.toContain('--tab-capsule-gap-start')
    expect(css).toContain(
      '[data-tab-pill-track] :is([data-tab-overflow-start], [data-tab-overflow-end])'
    )
    expect(css).toContain('background-color: transparent;')

    // Global Apple HIG tokens: unified single-source spacing, concentric pills, 2-stage motion & selection ceiling.
    expect(css).toContain('--orca-shell-gap: 8px;')
    expect(css).toContain('--orca-pill-height: 32px;')
    expect(css).toContain('--orca-pill-inset: 3px;')
    expect(css).toContain('--orca-pill-item-gap: 2px;')
    expect(css).toContain('--orca-shell-ease: cubic-bezier(0.32, 0.72, 0, 1);')
    expect(css).toContain('--orca-shell-duration: 440ms;')
    expect(css).toContain('--orca-motion-ease: var(--orca-shell-ease);')
    expect(css).toContain('--orca-selection-bg:')
    expect(css).toContain('--orca-focus-ring:')
    expect(css).toContain('[data-orca-collapse]')
    expect(css).toContain('grid-template-rows: 0fr;')
    expect(css).not.toContain('outline: 1px solid currentColor;')
    expect(css).not.toContain('outline: 2px solid currentColor;')
    expect(css).not.toContain('--tab-capsule-bg: rgb(255 255 255 / 0.96);')
    expect(css).not.toContain('--sidebar-selection-bg: rgb(255 255 255 / 0.97);')

    // #1 Sticky headers must stay opaque-backed frosted glass (never transparent bleed-through) with full-bleed top seal.
    expect(css).not.toMatch(
      /\[data-worktree-sticky-header-active\]\s*\{\s*background-color:\s*transparent/
    )
    expect(css).toContain('--sidebar-sticky-header-bg: rgb(235 238 245 / 0.99);')
    expect(css).toContain('--sidebar-sticky-header-bg: rgb(22 25 32 / 0.99);')
    expect(css).toContain('0 -2px 0 var(--sidebar-sticky-header-bg')

    // #6 Zero-fade >=60fps reversible 2-stage geometric sidebar & module motion (no opacity fade, no backdrop-filter on morphing outline).
    expect(css).toContain('transition: width var(--sidebar-width-expand-motion);')
    expect(css).toContain('transition: width var(--sidebar-width-collapse-motion);')
    expect(css).not.toMatch(/\[data-sidebar-glass-outline\]\s*\{[^}]*backdrop-filter:/)
    expect(css).not.toMatch(/\[data-orca-collapse='closed'\]\s*\{[^}]*opacity:\s*0;/)
    const motionTs = readFileSync(
      path.resolve(__dirname, '../../../app-shell/chrome/sidebar-two-stage-motion.ts'),
      'utf8'
    )
    expect(motionTs).toContain('createLeftSidebarTwoStageController')
    expect(motionTs).toContain('measureContentHeight')
    expect(motionTs).not.toMatch(/\.opacity\s*=/)
    const foldCss = readFileSync(
      path.resolve(__dirname, '../../sidebar/sidebar-section-fold.css'),
      'utf8'
    )
    expect(foldCss).not.toContain('opacity: 0;')
    const revealTs = readFileSync(
      path.resolve(__dirname, '../../../app-shell/chrome/use-sidebar-content-reveal.ts'),
      'utf8'
    )
    expect(revealTs).not.toMatch(/opacity\s*:/)
    const leftColTsx = readFileSync(
      path.resolve(__dirname, '../../../app-shell/chrome/AppShellLeftColumn.tsx'),
      'utf8'
    )
    expect(leftColTsx).toContain("getAttribute('data-sidebar-resizing') === 'true'")
    expect(leftColTsx).toContain('createLeftSidebarTwoStageController')

    // #12 Concentric 32px pill track (48px header, 8px top/bottom outer gaps, 3px inner inset) + full-pill hover.
    expect(css).toContain('--chrome-pill-thickness: var(--orca-pill-height);')
    expect(css).not.toContain('background-clip: content-box;')

    // #13 Open popup triggers freeze dock magnification CSS & keep >=8px spacing.
    expect(css).toContain(
      "[data-dock-magnify-item]:is([aria-expanded='true'], [data-state='open'])"
    )

    // #7 & #9 Atomic Surface + Ink pairing prevents white-on-white pills or footer icons under light mode + dark wallpaper.
    expect(css).toContain('--tab-capsule-bg: rgb(52 56 68 / 0.9);')
    expect(css).toContain('--sidebar-selection-bg: rgb(52 56 68 / 0.9);')
    expect(css).toContain('--sidebar-selection-foreground: rgb(255 255 255);')
    expect(css).toContain("[data-liquid-glass-footer-ink='dark']")
    expect(css).toContain("[data-liquid-glass-footer-ink='light']")
    expect(css).toMatch(
      /\[data-liquid-glass-footer-ink='dark'\][\s\S]*?\[data-sidebar-footer-toolbar\]\s+button\s*\{[\s\S]*?color:\s*rgb\(14 17 24\);/
    )
    expect(css).toContain('[data-repo-mark-letters]')
    expect(css).toContain('background-color: var(--mark-bg-dark);')
    expect(css).toContain('color: var(--mark-fg-dark);')

    // #8 Right sidebar uses transparent top header + OpenMenuBar glass pill track + flush reading body card.
    expect(css).toContain('[data-right-sidebar-pill-track]')
    expect(css).toContain('[data-right-sidebar-body-card]')

    // #10 Left sidebar footer bottom margin aligns 0px flush with chat composer & right comment box (8px + 12px = 20px).
    expect(css).toContain('calc(var(--orca-shell-gap) + 12px)')

    // #11 Both user & assistant chat bubbles zero out first-child top and last-child bottom margins so text sits vertically centered.
    const mdCss = readFileSync(
      path.resolve(__dirname, '../../native-chat/markdown/native-chat-markdown.css'),
      'utf8'
    )
    expect(mdCss).toContain('.native-chat-markdown > p:last-child {\n  margin-bottom: 0;\n}')
    expect(mdCss).toContain('.native-chat-markdown > :last-child,')
  })

  it('enforces exact 2-level 38px left-sidebar alignment and max-1-icon Bots child cards', async () => {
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

    const cardTemplate = readFileSync(
      path.resolve(__dirname, '../../sidebar/workspace-card/template/default-workspace-card.json'),
      'utf8'
    )
    expect(cardTemplate).toContain('{ "el": "LineAgents", "when": "false" }')
    expect(cardTemplate).toContain('{ "el": "LineAgentMore", "when": "false" }')

    // Idle bot side chats (live === 'idle') must align text at exact 38px (4px + 34px), not 18px.
    const botChatsTsx = readFileSync(
      path.resolve(__dirname, '../../bots/BotSidebarChats.tsx'),
      'utf8'
    )
    expect(botChatsTsx).toContain("chat.live === 'replying' || chat.live === 'needs-you'")
  })
})
